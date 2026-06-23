import {
  addUsageRecord,
  getOpenAIProviderAccountsForRefresh,
  getProviderAccountSecretById,
  updateProviderLastRefresh,
} from '../src/db/database.js';
import {
  createMockOpenAIStats,
  refreshOpenAIStats,
  testOpenAIConnection,
} from '../src/providers/openai.js';
import { normalizeOpenAIError } from '../src/services/error-normalizer.js';
import { decryptApiKey } from './secure-store.js';

function todayStamp() {
  const now = new Date();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${now.getFullYear()}-${month}-${day}`;
}

function getOpenAIAccount(providerId, { requireKey = true } = {}) {
  const account = getProviderAccountSecretById(providerId);
  if (!account) throw new Error('未找到 OpenAI 平台配置。');
  if (account.provider_type !== 'openai') throw new Error('该平台将在后续阶段接入。');
  if (!account.is_enabled) throw new Error('该 OpenAI 平台已停用，请启用后再刷新。');

  if (!requireKey) return account;
  if (!account.api_key_encrypted) throw new Error('OpenAI API Key 尚未配置。');
  const apiKey = decryptApiKey(account.api_key_encrypted);
  return { ...account, api_key: apiKey };
}

function publicStats(stats) {
  return {
    provider_name: stats.provider_name,
    provider_account_id: stats.provider_account_id,
    display_name: stats.display_name,
    today: stats.today,
    month: stats.month,
    is_mock: Boolean(stats.is_mock),
    mock_label: stats.mock_label ?? null,
  };
}

function persistRefreshSummary(providerId, stats) {
  const recordedAt = new Date().toISOString();
  const source = stats.is_mock ? 'official_api_mock' : 'official_api';
  const model = stats.is_mock ? '仅开发测试数据 · OpenAI 今日汇总' : 'OpenAI 今日汇总';
  const requestId = `openai:${providerId}:${stats.is_mock ? 'mock:' : ''}summary:today:${todayStamp()}`;

  addUsageRecord({
    provider_account_id: providerId,
    request_id: requestId,
    model,
    source,
    request_count: stats.today.request_count,
    input_tokens: stats.today.input_tokens,
    output_tokens: stats.today.output_tokens,
    cached_tokens: stats.today.cached_tokens,
    reasoning_tokens: stats.today.reasoning_tokens,
    total_tokens: stats.today.total_tokens,
    cost_amount: stats.today.cost_usd,
    cost_usd: stats.today.cost_usd,
    currency: 'USD',
    raw_usage_json: {
      marker: stats.is_mock ? '仅开发测试数据' : 'OpenAI 官方接口刷新汇总',
      today: stats.today,
      month_cost_usd: stats.month.cost_usd,
    },
    occurred_at: recordedAt,
    recorded_at: recordedAt,
  });
}

function markRefreshError(providerId, error) {
  const normalized = normalizeOpenAIError(error);
  updateProviderLastRefresh(providerId, {
    last_refresh_at: new Date().toISOString(),
    last_status: 'error',
    last_error: normalized.message,
  });
  return normalized;
}

export async function testOpenAIAccount(providerId) {
  try {
    const account = getOpenAIAccount(providerId);
    const result = await testOpenAIConnection(account);
    updateProviderLastRefresh(providerId, {
      last_refresh_at: new Date().toISOString(),
      last_status: 'normal',
      last_error: null,
    });
    return result;
  } catch (error) {
    try {
      throw markRefreshError(providerId, error);
    } catch (markError) {
      throw normalizeOpenAIError(markError);
    }
  }
}

export async function refreshOpenAIAccount(providerId, options = {}) {
  const mock = Boolean(options.mock);
  try {
    const account = getOpenAIAccount(providerId, { requireKey: !mock });
    const stats = mock ? createMockOpenAIStats(account) : await refreshOpenAIStats(account);
    persistRefreshSummary(providerId, stats);
    updateProviderLastRefresh(providerId, {
      last_refresh_at: new Date().toISOString(),
      last_status: 'normal',
      last_error: null,
    });
    return publicStats(stats);
  } catch (error) {
    try {
      throw markRefreshError(providerId, error);
    } catch (markError) {
      throw normalizeOpenAIError(markError);
    }
  }
}

export async function refreshAllOpenAIAccounts(options = {}) {
  const accounts = getOpenAIProviderAccountsForRefresh();
  const results = [];

  for (const account of accounts) {
    try {
      const data = await refreshOpenAIAccount(account.id, options);
      results.push({ provider_account_id: account.id, ok: true, data });
    } catch (error) {
      const normalized = normalizeOpenAIError(error);
      results.push({ provider_account_id: account.id, ok: false, error: normalized.message });
    }
  }

  return results;
}
