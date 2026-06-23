import { normalizeOpenRouterError } from '../services/error-normalizer.js';
import { sanitizeRawPayload } from '../services/usage-normalizer.js';
import { PROVIDER_TYPES } from './provider-types.js';

const OPENROUTER_API_BASE = 'https://openrouter.ai/api/v1';
const REQUEST_TIMEOUT_MS = 25_000;

function toNumber(value, fallback = 0) {
  const number = Number(value);
  return Number.isFinite(number) ? number : fallback;
}

function toNullableNumber(value) {
  const number = Number(value);
  return Number.isFinite(number) ? number : null;
}

function getApiKey(providerAccount = {}) {
  const apiKey = String(providerAccount.api_key ?? '').trim();
  if (!apiKey) throw new Error('OpenRouter API Key 尚未配置。');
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

async function requestOpenRouter(pathname, apiKey) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
  try {
    const response = await fetch(`${OPENROUTER_API_BASE}${pathname}`, {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        Accept: 'application/json',
      },
      signal: controller.signal,
    });
    const body = await parseResponseBody(response);
    if (!response.ok) {
      const error = new Error('OpenRouter request failed');
      error.status = response.status;
      error.body = sanitizeRawPayload(body);
      throw normalizeOpenRouterError(error);
    }
    return sanitizeRawPayload(body);
  } catch (error) {
    throw normalizeOpenRouterError(error);
  } finally {
    clearTimeout(timeout);
  }
}

export async function testOpenRouterConnection(providerAccount) {
  const stats = await refreshOpenRouterStats(providerAccount);
  return {
    ok: true,
    message: 'OpenRouter 连接成功，已获取额度信息。',
    summary: {
      total_credits: stats.credits.total_credits,
      total_usage: stats.credits.total_usage,
      remaining_credits: stats.credits.remaining_credits,
    },
  };
}

export async function fetchOpenRouterCredits(providerAccount) {
  return requestOpenRouter('/credits', getApiKey(providerAccount));
}

export async function fetchOpenRouterKey(providerAccount) {
  return requestOpenRouter('/key', getApiKey(providerAccount));
}

export function normalizeOpenRouterCredits(rawCredits = {}) {
  const data = rawCredits?.data && typeof rawCredits.data === 'object' ? rawCredits.data : {};
  const totalCredits = toNumber(data.total_credits);
  const totalUsage = toNumber(data.total_usage);
  return {
    provider_name: 'openrouter',
    display_name: 'OpenRouter',
    total_credits: totalCredits,
    total_usage: totalUsage,
    remaining_credits: totalCredits - totalUsage,
    currency: 'USD',
    has_data: data.total_credits !== undefined || data.total_usage !== undefined,
    raw: sanitizeRawPayload(rawCredits),
  };
}

export function normalizeOpenRouterKey(rawKey = {}) {
  const data = rawKey?.data && typeof rawKey.data === 'object' ? rawKey.data : {};
  return {
    provider_name: 'openrouter',
    display_name: 'OpenRouter',
    key_label: data.label ?? null,
    usage: toNumber(data.usage),
    usage_daily: toNumber(data.usage_daily),
    usage_weekly: toNumber(data.usage_weekly),
    usage_monthly: toNumber(data.usage_monthly),
    limit: toNullableNumber(data.limit),
    limit_remaining: toNullableNumber(data.limit_remaining),
    limit_reset: data.limit_reset ?? null,
    is_free_tier: Boolean(data.is_free_tier),
    is_management_key: Boolean(data.is_management_key),
    rate_limit: data.rate_limit ?? null,
    expires_at: data.expires_at ?? null,
    currency: 'USD',
    has_data: Object.keys(data).length > 0,
    raw: sanitizeRawPayload(rawKey),
  };
}

export async function refreshOpenRouterStats(providerAccount) {
  const [rawCredits, rawKey] = await Promise.all([
    fetchOpenRouterCredits(providerAccount),
    fetchOpenRouterKey(providerAccount),
  ]);
  const credits = normalizeOpenRouterCredits(rawCredits);
  const key = normalizeOpenRouterKey(rawKey);

  return {
    provider_name: 'openrouter',
    provider_account_id: providerAccount.id ?? null,
    display_name: providerAccount.display_name || 'OpenRouter',
    status: 'normal',
    credits: {
      total_credits: credits.total_credits,
      total_usage: credits.total_usage,
      remaining_credits: credits.remaining_credits,
      currency: credits.currency,
      has_data: credits.has_data,
    },
    key: {
      key_label: key.key_label,
      usage: key.usage,
      usage_daily: key.usage_daily,
      usage_weekly: key.usage_weekly,
      usage_monthly: key.usage_monthly,
      limit: key.limit,
      limit_remaining: key.limit_remaining,
      limit_reset: key.limit_reset,
      is_free_tier: key.is_free_tier,
      is_management_key: key.is_management_key,
      expires_at: key.expires_at,
      currency: key.currency,
      has_data: key.has_data,
    },
    raw: {
      credits: credits.raw,
      key: key.raw,
    },
    is_mock: false,
  };
}

export function createMockOpenRouterStats(providerAccount = {}) {
  return {
    provider_name: 'openrouter',
    provider_account_id: providerAccount.id ?? null,
    display_name: providerAccount.display_name || 'OpenRouter',
    status: 'normal',
    credits: {
      total_credits: 100.5,
      total_usage: 25.75,
      remaining_credits: 74.75,
      currency: 'USD',
      has_data: true,
    },
    key: {
      key_label: '仅开发测试数据',
      usage: 25.75,
      usage_daily: 1.2,
      usage_weekly: 8.9,
      usage_monthly: 25.75,
      limit: 100,
      limit_remaining: 74.25,
      limit_reset: null,
      is_free_tier: false,
      is_management_key: false,
      expires_at: null,
      currency: 'USD',
      has_data: true,
    },
    raw: {
      marker: '仅开发测试数据',
      generated_at: new Date().toISOString(),
    },
    is_mock: true,
    mock_label: '仅开发测试数据',
  };
}

export const openRouterProvider = {
  id: PROVIDER_TYPES.OPENROUTER,
  name: 'OpenRouter',
  enabled: true,
  testConnection: testOpenRouterConnection,
  fetchCredits: fetchOpenRouterCredits,
  fetchKey: fetchOpenRouterKey,
  refresh: refreshOpenRouterStats,
};
