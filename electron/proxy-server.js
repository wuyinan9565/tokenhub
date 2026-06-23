import http from 'node:http';
import { randomUUID } from 'node:crypto';
import {
  addUsageRecord,
  getProviderAccountSecretsByType,
  getProviderAccountsForRefresh,
  getUsageRecords,
  getUsageSummary,
} from '../src/db/database.js';
import { estimateModelCost } from '../src/services/cost-calculator.js';
import { sanitizeRawPayload } from '../src/services/usage-normalizer.js';
import { readLocalConfig, saveLocalConfig } from './config-store.js';
import { decryptApiKey } from './secure-store.js';

const HOST = '127.0.0.1';
const SUPPORTED_PATH = '/v1/chat/completions';
const PROVIDER_LABELS = {
  openai: 'OpenAI',
  openrouter: 'OpenRouter',
  deepseek: 'DeepSeek',
  'openai-compatible': 'OpenAI-Compatible',
  qwen: '通义千问',
  doubao: '豆包',
};

const DEFAULT_BASE_URLS = {
  openai: 'https://api.openai.com/v1',
  openrouter: 'https://openrouter.ai/api/v1',
  deepseek: 'https://api.deepseek.com/v1',
};

function jsonResponse(response, statusCode, payload) {
  const body = JSON.stringify(payload);
  response.writeHead(statusCode, {
    'content-type': 'application/json; charset=utf-8',
    'content-length': Buffer.byteLength(body),
  });
  response.end(body);
}

function readRequestBody(request) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    request.on('data', (chunk) => chunks.push(chunk));
    request.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
    request.on('error', reject);
  });
}

function parseJsonBody(text) {
  try {
    return text ? JSON.parse(text) : {};
  } catch {
    throw new Error('请求体必须是有效的 JSON。');
  }
}

function stripV1Path(pathname) {
  return pathname.replace(/^\/v1(?=\/|$)/, '') || '/';
}

function buildForwardUrl(baseUrl, pathname) {
  const normalizedBase = String(baseUrl ?? '').trim().replace(/\/+$/, '');
  const targetPath = stripV1Path(pathname).replace(/^\/+/, '');
  return `${normalizedBase}/${targetPath}`;
}

function normalizeUsage(usage = {}) {
  const inputTokens = Number(usage.prompt_tokens ?? usage.input_tokens ?? 0) || 0;
  const outputTokens = Number(usage.completion_tokens ?? usage.output_tokens ?? 0) || 0;
  const cachedTokens = Number(
    usage.cached_tokens
    ?? usage.input_cached_tokens
    ?? usage.prompt_tokens_details?.cached_tokens
    ?? 0,
  ) || 0;
  const totalTokens = Number(usage.total_tokens ?? inputTokens + outputTokens) || inputTokens + outputTokens;

  return {
    input_tokens: inputTokens,
    output_tokens: outputTokens,
    cached_tokens: cachedTokens,
    reasoning_tokens: Number(usage.reasoning_tokens ?? usage.completion_tokens_details?.reasoning_tokens ?? 0) || 0,
    total_tokens: totalTokens,
  };
}

function publicProxyStatus(server, config) {
  const running = Boolean(server);
  return {
    running,
    host: HOST,
    port: config.proxyPort,
    baseUrl: `http://${HOST}:${config.proxyPort}/v1`,
    defaultProxyProvider: config.defaultProxyProvider,
    saveRequestSummary: config.saveRequestSummary,
  };
}

function findProviderAccount(providerType) {
  const accounts = getProviderAccountSecretsByType(providerType);
  if (!accounts.length) throw new Error('尚未添加该平台账号，请先到“平台管理”中添加 API Key。');
  const account = accounts[0];
  if (!account.is_enabled) throw new Error('该平台当前未启用，请先在“平台管理”中启用。');
  return account;
}

function resolveBaseUrl(account) {
  if (DEFAULT_BASE_URLS[account.provider_type]) return DEFAULT_BASE_URLS[account.provider_type];
  const baseUrl = String(account.base_url ?? '').trim();
  if (!baseUrl) throw new Error('该平台缺少 base_url，请先在“平台管理”中填写。');
  return baseUrl;
}

function accountWithKey(account) {
  try {
    const apiKey = decryptApiKey(account.api_key_encrypted);
    if (!apiKey) throw new Error();
    return { ...account, api_key: apiKey };
  } catch {
    throw new Error('API Key 解密失败，请重新保存该平台的 Key。');
  }
}

function forwardHeaders(providerType, apiKey) {
  const headers = {
    authorization: `Bearer ${apiKey}`,
    'content-type': 'application/json',
    accept: 'application/json',
  };
  if (providerType === 'openrouter') {
    headers['http-referer'] = 'TokenHub';
    headers['x-title'] = 'TokenHub';
  }
  return headers;
}

function parseResponseJson(text) {
  try {
    return text ? JSON.parse(text) : null;
  } catch {
    return null;
  }
}

function usageMeta({ hasUsage, priceUnknown, model, providerType, cost }) {
  if (!hasUsage) return { usage_missing: true, message: '请求成功，但平台未返回 token 用量，已记录请求次数。' };
  if (priceUnknown) return { price_unknown: true, message: cost.message };
  return { price_unknown: false, message: null, model, provider: providerType };
}

export function createProxyServer({ configPath }) {
  let server = null;

  function getConfig() {
    return readLocalConfig(configPath);
  }

  function setConfig(updates) {
    const wasRunning = Boolean(server);
    const oldPort = getConfig().proxyPort;
    const nextConfig = saveLocalConfig(configPath, updates);
    if (wasRunning && nextConfig.proxyPort !== oldPort) {
      return stop().then(() => start()).then(() => nextConfig);
    }
    return Promise.resolve(nextConfig);
  }

  function status() {
    return publicProxyStatus(server, getConfig());
  }

  async function writeProxyUsage({
    providerAccountId,
    providerType,
    model,
    usage,
    hasUsage,
    isMock = false,
    responseStatus = 200,
  }) {
    const normalizedUsage = hasUsage ? normalizeUsage(usage) : {
      input_tokens: 0,
      output_tokens: 0,
      cached_tokens: 0,
      reasoning_tokens: 0,
      total_tokens: 0,
    };
    const cost = hasUsage
      ? estimateModelCost({ provider: providerType, model, ...normalizedUsage })
      : { cost_usd: null, cost_cny: null, currency: 'USD', price_unknown: false, message: null };
    const meta = usageMeta({
      hasUsage,
      priceUnknown: cost.price_unknown,
      model,
      providerType,
      cost,
    });

    return addUsageRecord({
      provider_account_id: providerAccountId,
      request_id: `local_proxy:${isMock ? 'mock:' : ''}${randomUUID()}`,
      model: model || 'unknown',
      source: 'local_proxy',
      request_count: 1,
      input_tokens: normalizedUsage.input_tokens,
      output_tokens: normalizedUsage.output_tokens,
      cached_tokens: normalizedUsage.cached_tokens,
      reasoning_tokens: normalizedUsage.reasoning_tokens,
      total_tokens: normalizedUsage.total_tokens,
      cost_amount: cost.cost_usd ?? cost.cost_cny,
      cost_usd: cost.cost_usd,
      cost_cny: cost.cost_cny,
      currency: cost.currency ?? 'USD',
      raw_usage_json: {
        ...meta,
        usage: hasUsage ? sanitizeRawPayload(usage) : null,
        response_status: responseStatus,
        provider: providerType,
        model,
        mock_label: isMock ? '仅开发测试数据' : null,
      },
      occurred_at: new Date().toISOString(),
      recorded_at: new Date().toISOString(),
    });
  }

  async function handleChatCompletions(request, response) {
    if (request.method !== 'POST' || new URL(request.url, `http://${HOST}`).pathname !== SUPPORTED_PATH) {
      jsonResponse(response, 404, { error: { message: '当前版本只支持 POST /v1/chat/completions。' } });
      return;
    }

    try {
      const config = getConfig();
      if (!config.defaultProxyProvider) throw new Error('请先选择默认代理平台。');

      const rawBody = await readRequestBody(request);
      const body = parseJsonBody(rawBody);
      const model = String(body.model ?? 'unknown').trim() || 'unknown';
      const account = accountWithKey(findProviderAccount(config.defaultProxyProvider));
      const baseUrl = resolveBaseUrl(account);
      const targetUrl = buildForwardUrl(baseUrl, SUPPORTED_PATH);

      const upstream = await fetch(targetUrl, {
        method: 'POST',
        headers: forwardHeaders(account.provider_type, account.api_key),
        body: rawBody,
      });
      const buffer = Buffer.from(await upstream.arrayBuffer());
      const contentType = upstream.headers.get('content-type') || 'application/json; charset=utf-8';
      response.writeHead(upstream.status, { 'content-type': contentType });
      response.end(buffer);

      const text = buffer.toString('utf8');
      const responseJson = contentType.includes('json') ? parseResponseJson(text) : null;
      const usage = responseJson?.usage ?? null;
      await writeProxyUsage({
        providerAccountId: account.id,
        providerType: account.provider_type,
        model: responseJson?.model ?? model,
        usage,
        hasUsage: Boolean(usage),
        responseStatus: upstream.status,
      });
    } catch (error) {
      const message = error instanceof Error && /[\u3400-\u9fff]/u.test(error.message)
        ? error.message
        : 'TokenHub 本地代理转发失败，请检查真实 API Key、base_url 或网络。';
      jsonResponse(response, 502, { error: { message } });
    }
  }

  function start() {
    if (server) return Promise.resolve(status());
    const config = getConfig();

    return new Promise((resolve, reject) => {
      const nextServer = http.createServer((request, response) => {
        handleChatCompletions(request, response);
      });

      nextServer.on('error', (error) => {
        server = null;
        if (error?.code === 'EADDRINUSE') {
          reject(new Error(`端口 ${config.proxyPort} 已被占用，请在设置中换一个端口。`));
          return;
        }
        reject(new Error('本地代理启动失败，请稍后重试。'));
      });

      nextServer.listen(config.proxyPort, HOST, () => {
        server = nextServer;
        resolve(status());
      });
    });
  }

  function stop() {
    return new Promise((resolve, reject) => {
      if (!server) {
        resolve(status());
        return;
      }
      const closingServer = server;
      server = null;
      closingServer.close((error) => {
        if (error) reject(new Error('本地代理停止失败，请稍后重试。'));
        else resolve(status());
      });
    });
  }

  function getTodayStats() {
    return getUsageSummary({ source: 'local_proxy', range: 'today' });
  }

  function getRecentLogs() {
    return getUsageRecords({ source: 'local_proxy', limit: 10 });
  }

  async function mockChatCompletion() {
    const config = getConfig();
    const accounts = getProviderAccountsForRefresh(config.defaultProxyProvider);
    const account = accounts[0] ?? { id: null, provider_type: config.defaultProxyProvider };
    await writeProxyUsage({
      providerAccountId: account.id,
      providerType: config.defaultProxyProvider,
      model: config.defaultProxyProvider === 'openrouter' ? 'openai/gpt-4o-mini' : 'gpt-4o-mini',
      usage: {
        prompt_tokens: 120,
        completion_tokens: 48,
        total_tokens: 168,
      },
      hasUsage: true,
      isMock: true,
      responseStatus: 200,
    });
    return {
      mock_label: '仅开发测试数据',
      message: '仅开发测试数据已写入本地代理日志。',
      stats: getTodayStats(),
      recentLogs: getRecentLogs(),
    };
  }

  return {
    start,
    stop,
    status,
    getConfig,
    setConfig,
    getTodayStats,
    getRecentLogs,
    mockChatCompletion,
  };
}

export { PROVIDER_LABELS };
