import {
  deepSeekBalanceUnavailableError,
  normalizeDeepSeekError,
} from '../services/error-normalizer.js';
import { sanitizeRawPayload } from '../services/usage-normalizer.js';
import { PROVIDER_TYPES } from './provider-types.js';

const DEEPSEEK_BALANCE_URL = 'https://api.deepseek.com/user/balance';
const REQUEST_TIMEOUT_MS = 25_000;

function toNumber(value, fallback = 0) {
  const number = Number(value);
  return Number.isFinite(number) ? number : fallback;
}

function getApiKey(providerAccount = {}) {
  const apiKey = String(providerAccount.api_key ?? '').trim();
  if (!apiKey) throw new Error('DeepSeek API Key 尚未配置。');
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

async function requestDeepSeekBalance(apiKey) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
  try {
    const response = await fetch(DEEPSEEK_BALANCE_URL, {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        Accept: 'application/json',
      },
      signal: controller.signal,
    });
    const body = await parseResponseBody(response);
    if (!response.ok) {
      const error = new Error('DeepSeek request failed');
      error.status = response.status;
      error.body = sanitizeRawPayload(body);
      throw normalizeDeepSeekError(error);
    }
    return sanitizeRawPayload(body);
  } catch (error) {
    throw normalizeDeepSeekError(error);
  } finally {
    clearTimeout(timeout);
  }
}

export async function testDeepSeekConnection(providerAccount) {
  const stats = await refreshDeepSeekStats(providerAccount);
  if (!stats.is_available) throw deepSeekBalanceUnavailableError();
  return {
    ok: true,
    message: 'DeepSeek 连接成功，已获取余额信息。',
    summary: stats.primary_balance,
  };
}

export async function fetchDeepSeekBalance(providerAccount) {
  return requestDeepSeekBalance(getApiKey(providerAccount));
}

export function normalizeDeepSeekBalance(rawBalance = {}) {
  const balanceInfos = Array.isArray(rawBalance.balance_infos) ? rawBalance.balance_infos : [];
  const balances = balanceInfos.map((item) => ({
    currency: String(item?.currency ?? '').trim().toUpperCase() || 'UNKNOWN',
    total_balance: toNumber(item?.total_balance),
    granted_balance: toNumber(item?.granted_balance),
    topped_up_balance: toNumber(item?.topped_up_balance),
  }));

  const primaryBalance = balances.find((item) => item.currency === 'CNY') ?? balances[0] ?? null;

  return {
    provider_name: 'deepseek',
    display_name: 'DeepSeek',
    is_available: rawBalance.is_available !== false,
    balances,
    primary_balance: primaryBalance,
    has_data: balances.length > 0,
    raw: sanitizeRawPayload(rawBalance),
  };
}

export async function refreshDeepSeekStats(providerAccount) {
  const rawBalance = await fetchDeepSeekBalance(providerAccount);
  const normalized = normalizeDeepSeekBalance(rawBalance);
  return {
    provider_name: 'deepseek',
    provider_account_id: providerAccount.id ?? null,
    display_name: providerAccount.display_name || 'DeepSeek',
    status: normalized.is_available ? 'normal' : 'error',
    is_available: normalized.is_available,
    balances: normalized.balances,
    primary_balance: normalized.primary_balance,
    raw: normalized.raw,
    is_mock: false,
  };
}

export function createMockDeepSeekStats(providerAccount = {}) {
  return {
    provider_name: 'deepseek',
    provider_account_id: providerAccount.id ?? null,
    display_name: providerAccount.display_name || 'DeepSeek',
    status: 'normal',
    is_available: true,
    balances: [{
      currency: 'CNY',
      total_balance: 110,
      granted_balance: 10,
      topped_up_balance: 100,
    }],
    primary_balance: {
      currency: 'CNY',
      total_balance: 110,
      granted_balance: 10,
      topped_up_balance: 100,
    },
    raw: {
      marker: '仅开发测试数据',
      generated_at: new Date().toISOString(),
    },
    is_mock: true,
    mock_label: '仅开发测试数据',
  };
}

export const deepSeekProvider = {
  id: PROVIDER_TYPES.DEEPSEEK,
  name: 'DeepSeek',
  enabled: true,
  testConnection: testDeepSeekConnection,
  fetchBalance: fetchDeepSeekBalance,
  refresh: refreshDeepSeekStats,
};
