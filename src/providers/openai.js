import { normalizeOpenAIError } from '../services/error-normalizer.js';
import {
  normalizeOpenAIUsageItem,
  sanitizeRawPayload,
  summarizeUsageRecords,
} from '../services/usage-normalizer.js';

const OPENAI_API_BASE = 'https://api.openai.com/v1';
const REQUEST_TIMEOUT_MS = 25_000;

function toUnixSeconds(date) {
  return Math.floor(date.getTime() / 1000);
}

function fromUnixSeconds(value) {
  const seconds = Number(value);
  if (!Number.isFinite(seconds) || seconds <= 0) return new Date().toISOString();
  return new Date(seconds * 1000).toISOString();
}

function startOfToday() {
  const now = new Date();
  return new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0, 0);
}

function startOfMonth() {
  const now = new Date();
  return new Date(now.getFullYear(), now.getMonth(), 1, 0, 0, 0, 0);
}

function getRangeParams(range = 'today') {
  if (range && typeof range === 'object') {
    const startTime = Number(range.start_time);
    const endTime = Number(range.end_time);
    if (!Number.isFinite(startTime) || !Number.isFinite(endTime) || startTime >= endTime) {
      throw new Error('OpenAI 查询时间范围无效');
    }
    return {
      start_time: Math.floor(startTime),
      end_time: Math.floor(endTime),
      bucket_width: range.bucket_width || '1d',
      limit: Math.min(Math.max(Number(range.limit) || 31, 1), 31),
    };
  }

  const now = new Date();
  if (range === 'month') {
    return {
      start_time: toUnixSeconds(startOfMonth()),
      end_time: toUnixSeconds(now),
      bucket_width: '1d',
      limit: 31,
    };
  }

  return {
    start_time: toUnixSeconds(startOfToday()),
    end_time: toUnixSeconds(now),
    bucket_width: '1h',
    limit: 24,
  };
}

function getCostParams(range = 'today') {
  const params = getRangeParams(range);
  return {
    start_time: params.start_time,
    end_time: params.end_time,
    limit: range === 'today' ? 7 : params.limit,
  };
}

function getApiKey(providerAccount = {}) {
  const apiKey = String(providerAccount.api_key ?? '').trim();
  if (!apiKey) throw new Error('OpenAI API Key 尚未配置。');
  return apiKey;
}

async function parseResponseBody(response) {
  const text = await response.text();
  if (!text) return {};
  try {
    return JSON.parse(text);
  } catch {
    return { raw_text: text.slice(0, 500) };
  }
}

async function requestOpenAI(pathname, params, apiKey) {
  const url = new URL(`${OPENAI_API_BASE}${pathname}`);
  Object.entries(params ?? {}).forEach(([key, value]) => {
    if (value !== undefined && value !== null && value !== '') url.searchParams.set(key, String(value));
  });

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
  try {
    const response = await fetch(url, {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        Accept: 'application/json',
      },
      signal: controller.signal,
    });
    const body = await parseResponseBody(response);
    if (!response.ok) {
      const error = new Error('OpenAI request failed');
      error.status = response.status;
      error.body = sanitizeRawPayload(body);
      throw normalizeOpenAIError(error);
    }
    return sanitizeRawPayload(body);
  } catch (error) {
    throw normalizeOpenAIError(error);
  } finally {
    clearTimeout(timeout);
  }
}

function extractUsageRecords(rawUsage = {}) {
  const buckets = Array.isArray(rawUsage.data) ? rawUsage.data : [];
  const records = [];

  for (const bucket of buckets) {
    const bucketResults = Array.isArray(bucket?.results) ? bucket.results : [];
    const occurredAt = fromUnixSeconds(bucket?.end_time ?? bucket?.start_time);
    if (bucketResults.length) {
      for (const result of bucketResults) {
        records.push(normalizeOpenAIUsageItem(result, { occurred_at: occurredAt }));
      }
    } else if (
      bucket
      && (
        bucket.input_tokens !== undefined
        || bucket.output_tokens !== undefined
        || bucket.num_model_requests !== undefined
      )
    ) {
      records.push(normalizeOpenAIUsageItem(bucket, { occurred_at: occurredAt }));
    }
  }

  if (!records.length && Array.isArray(rawUsage.results)) {
    for (const result of rawUsage.results) {
      records.push(normalizeOpenAIUsageItem(result, { occurred_at: new Date().toISOString() }));
    }
  }

  return records;
}

function extractCostRecords(rawCosts = {}) {
  const buckets = Array.isArray(rawCosts.data) ? rawCosts.data : [];
  const records = [];

  for (const bucket of buckets) {
    const results = Array.isArray(bucket?.results) ? bucket.results : [];
    const occurredAt = fromUnixSeconds(bucket?.end_time ?? bucket?.start_time);
    for (const result of results) {
      const amount = result?.amount ?? {};
      const value = Number(amount.value ?? 0);
      const currency = String(amount.currency ?? 'USD').toUpperCase();
      records.push({
        amount: Number.isFinite(value) ? value : 0,
        currency,
        start_time: bucket?.start_time ?? result?.start_time ?? null,
        end_time: bucket?.end_time ?? result?.end_time ?? null,
        occurred_at: occurredAt,
        raw: sanitizeRawPayload(result),
      });
    }
  }

  if (!records.length && Array.isArray(rawCosts.results)) {
    for (const result of rawCosts.results) {
      const amount = result?.amount ?? {};
      const value = Number(amount.value ?? 0);
      records.push({
        amount: Number.isFinite(value) ? value : 0,
        currency: String(amount.currency ?? 'USD').toUpperCase(),
        start_time: result?.start_time ?? null,
        end_time: result?.end_time ?? null,
        occurred_at: new Date().toISOString(),
        raw: sanitizeRawPayload(result),
      });
    }
  }

  return records;
}

export async function testOpenAIConnection(providerAccount) {
  const rawUsage = await fetchOpenAIUsage(providerAccount, 'today');
  const normalized = normalizeOpenAIUsage(rawUsage);
  const hasUsage = normalized.records.length > 0 && normalized.summary.request_count + normalized.summary.input_tokens + normalized.summary.output_tokens > 0;

  return {
    ok: true,
    has_usage: hasUsage,
    message: hasUsage
      ? '连接成功，已确认可以访问 OpenAI 用量接口。'
      : '连接成功，但当前时间段暂无用量数据。',
    summary: normalized.summary,
  };
}

export async function fetchOpenAIUsage(providerAccount, range = 'today') {
  return requestOpenAI('/organization/usage/completions', getRangeParams(range), getApiKey(providerAccount));
}

export async function fetchOpenAICosts(providerAccount, range = 'today') {
  return requestOpenAI('/organization/costs', getCostParams(range), getApiKey(providerAccount));
}

export function normalizeOpenAIUsage(rawUsage = {}) {
  const records = extractUsageRecords(rawUsage);
  return {
    records,
    summary: summarizeUsageRecords(records),
    has_data: records.length > 0,
    raw: sanitizeRawPayload(rawUsage),
  };
}

export function normalizeOpenAICosts(rawCosts = {}) {
  const records = extractCostRecords(rawCosts);
  const totalUsd = records.reduce((sum, item) => {
    if (item.currency !== 'USD') return sum;
    return sum + item.amount;
  }, 0);

  return {
    records,
    cost_usd: totalUsd,
    currency: 'USD',
    has_data: records.length > 0,
    raw: sanitizeRawPayload(rawCosts),
  };
}

export async function refreshOpenAIStats(providerAccount) {
  const [todayUsageRaw, monthUsageRaw, todayCostsRaw, monthCostsRaw] = await Promise.all([
    fetchOpenAIUsage(providerAccount, 'today'),
    fetchOpenAIUsage(providerAccount, 'month'),
    fetchOpenAICosts(providerAccount, 'today'),
    fetchOpenAICosts(providerAccount, 'month'),
  ]);

  const todayUsage = normalizeOpenAIUsage(todayUsageRaw);
  const monthUsage = normalizeOpenAIUsage(monthUsageRaw);
  const todayCosts = normalizeOpenAICosts(todayCostsRaw);
  const monthCosts = normalizeOpenAICosts(monthCostsRaw);

  return {
    provider_name: 'openai',
    provider_account_id: providerAccount.id ?? null,
    display_name: providerAccount.display_name || 'OpenAI',
    today: {
      ...todayUsage.summary,
      cost_usd: todayCosts.cost_usd,
    },
    month: {
      ...monthUsage.summary,
      cost_usd: monthCosts.cost_usd,
    },
    raw: {
      today_usage: todayUsage.raw,
      month_usage: monthUsage.raw,
      today_costs: todayCosts.raw,
      month_costs: monthCosts.raw,
    },
    usage_records: todayUsage.records,
    cost_records: {
      today: todayCosts.records,
      month: monthCosts.records,
    },
    is_mock: false,
  };
}

export function createMockOpenAIStats(providerAccount = {}) {
  const now = new Date().toISOString();
  return {
    provider_name: 'openai',
    provider_account_id: providerAccount.id ?? null,
    display_name: providerAccount.display_name || 'OpenAI',
    today: {
      request_count: 18,
      input_tokens: 128_640,
      output_tokens: 41_280,
      cached_tokens: 23_500,
      reasoning_tokens: 0,
      total_tokens: 169_920,
      cost_usd: 0.32,
      cost_cny: 0,
    },
    month: {
      request_count: 214,
      input_tokens: 1_820_000,
      output_tokens: 604_000,
      cached_tokens: 410_000,
      reasoning_tokens: 0,
      total_tokens: 2_424_000,
      cost_usd: 7.86,
      cost_cny: 0,
    },
    raw: {
      marker: '仅开发测试数据',
      generated_at: now,
    },
    usage_records: [
      normalizeOpenAIUsageItem({
        model: 'gpt-4.1-mini',
        num_model_requests: 18,
        input_tokens: 128_640,
        output_tokens: 41_280,
        input_cached_tokens: 23_500,
      }, { occurred_at: now, recorded_at: now }),
    ],
    cost_records: {
      today: [{ amount: 0.32, currency: 'USD', occurred_at: now, raw: { marker: '仅开发测试数据' } }],
      month: [{ amount: 7.86, currency: 'USD', occurred_at: now, raw: { marker: '仅开发测试数据' } }],
    },
    is_mock: true,
    mock_label: '仅开发测试数据',
  };
}

export const openAIProvider = {
  id: 'openai',
  name: 'OpenAI',
  enabled: true,
  testConnection: testOpenAIConnection,
  fetchUsage: fetchOpenAIUsage,
  fetchCosts: fetchOpenAICosts,
  refresh: refreshOpenAIStats,
};
