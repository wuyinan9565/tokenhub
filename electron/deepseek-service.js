import {
  addUsageRecord,
  getProviderAccountSecretById,
  getProviderAccountsForRefresh,
  updateProviderLastRefresh,
} from '../src/db/database.js';
import {
  createMockDeepSeekStats,
  refreshDeepSeekStats,
  testDeepSeekConnection,
} from '../src/providers/deepseek.js';
import { normalizeDeepSeekError } from '../src/services/error-normalizer.js';
import { decryptApiKey } from './secure-store.js';

function todayStamp() {
  const now = new Date();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${now.getFullYear()}-${month}-${day}`;
}

function getDeepSeekAccount(providerId, { requireKey = true } = {}) {
  const account = getProviderAccountSecretById(providerId);
  if (!account) throw new Error('未找到 DeepSeek 平台配置。');
  if (account.provider_type !== 'deepseek') throw new Error('该平台将在后续阶段接入。');
  if (!account.is_enabled) throw new Error('该 DeepSeek 平台已停用，请启用后再刷新。');

  if (!requireKey) return account;
  if (!account.api_key_encrypted) throw new Error('DeepSeek API Key 尚未配置。');
  const apiKey = decryptApiKey(account.api_key_encrypted);
  return { ...account, api_key: apiKey };
}

function publicStats(stats) {
  return {
    provider_name: stats.provider_name,
    provider_account_id: stats.provider_account_id,
    display_name: stats.display_name,
    status: stats.status,
    is_available: stats.is_available,
    balances: stats.balances,
    primary_balance: stats.primary_balance,
    is_mock: Boolean(stats.is_mock),
    mock_label: stats.mock_label ?? null,
  };
}

function persistRefreshSummary(providerId, stats) {
  const recordedAt = new Date().toISOString();
  const source = stats.is_mock ? 'official_api_mock' : 'official_api';
  const model = stats.is_mock ? '仅开发测试数据 · DeepSeek 余额刷新' : 'DeepSeek 余额刷新';
  const requestId = `deepseek:${providerId}:${stats.is_mock ? 'mock:' : ''}balance:${todayStamp()}`;
  const primaryBalance = stats.primary_balance ?? {};
  const currency = primaryBalance.currency ?? 'CNY';
  const totalBalance = Number(primaryBalance.total_balance) || 0;

  addUsageRecord({
    provider_account_id: providerId,
    request_id: requestId,
    model,
    source,
    request_count: 1,
    input_tokens: 0,
    output_tokens: 0,
    cached_tokens: 0,
    total_tokens: 0,
    cost_amount: totalBalance,
    cost_usd: currency === 'USD' ? totalBalance : 0,
    cost_cny: totalBalance,
    currency,
    raw_usage_json: {
      marker: stats.is_mock ? '仅开发测试数据' : 'DeepSeek 官方余额刷新',
      is_available: stats.is_available,
      balances: stats.balances,
      primary_balance: stats.primary_balance,
    },
    occurred_at: recordedAt,
    recorded_at: recordedAt,
  });
}

function markRefreshError(providerId, error) {
  const normalized = normalizeDeepSeekError(error);
  updateProviderLastRefresh(providerId, {
    last_refresh_at: new Date().toISOString(),
    last_status: 'error',
    last_error: normalized.message,
  });
  return normalized;
}

export async function testDeepSeekAccount(providerId) {
  try {
    const account = getDeepSeekAccount(providerId);
    const result = await testDeepSeekConnection(account);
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
      throw normalizeDeepSeekError(markError);
    }
  }
}

export async function refreshDeepSeekAccount(providerId, options = {}) {
  const mock = Boolean(options.mock);
  try {
    const account = getDeepSeekAccount(providerId, { requireKey: !mock });
    const stats = mock ? createMockDeepSeekStats(account) : await refreshDeepSeekStats(account);
    persistRefreshSummary(providerId, stats);
    updateProviderLastRefresh(providerId, {
      last_refresh_at: new Date().toISOString(),
      last_status: stats.is_available ? 'normal' : 'error',
      last_error: stats.is_available ? null : 'DeepSeek 账户余额可能不足，请登录 DeepSeek 平台检查充值状态。',
    });
    return publicStats(stats);
  } catch (error) {
    try {
      throw markRefreshError(providerId, error);
    } catch (markError) {
      throw normalizeDeepSeekError(markError);
    }
  }
}

export async function refreshAllDeepSeekAccounts(options = {}) {
  const accounts = getProviderAccountsForRefresh('deepseek');
  const results = [];

  for (const account of accounts) {
    try {
      const data = await refreshDeepSeekAccount(account.id, options);
      results.push({ provider_account_id: account.id, ok: true, data });
    } catch (error) {
      const normalized = normalizeDeepSeekError(error);
      results.push({ provider_account_id: account.id, ok: false, error: normalized.message });
    }
  }

  return results;
}
