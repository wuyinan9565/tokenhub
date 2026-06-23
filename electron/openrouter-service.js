import {
  addUsageRecord,
  getProviderAccountSecretById,
  getProviderAccountsForRefresh,
  updateProviderLastRefresh,
} from '../src/db/database.js';
import {
  createMockOpenRouterStats,
  refreshOpenRouterStats,
  testOpenRouterConnection,
} from '../src/providers/openrouter.js';
import { normalizeOpenRouterError } from '../src/services/error-normalizer.js';
import { decryptApiKey } from './secure-store.js';

function todayStamp() {
  const now = new Date();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${now.getFullYear()}-${month}-${day}`;
}

function getOpenRouterAccount(providerId, { requireKey = true } = {}) {
  const account = getProviderAccountSecretById(providerId);
  if (!account) throw new Error('未找到 OpenRouter 平台配置。');
  if (account.provider_type !== 'openrouter') throw new Error('该平台将在后续阶段接入。');
  if (!account.is_enabled) throw new Error('该 OpenRouter 平台已停用，请启用后再刷新。');

  if (!requireKey) return account;
  if (!account.api_key_encrypted) throw new Error('OpenRouter API Key 尚未配置。');
  const apiKey = decryptApiKey(account.api_key_encrypted);
  return { ...account, api_key: apiKey };
}

function publicStats(stats) {
  return {
    provider_name: stats.provider_name,
    provider_account_id: stats.provider_account_id,
    display_name: stats.display_name,
    status: stats.status,
    credits: stats.credits,
    key: stats.key,
    is_mock: Boolean(stats.is_mock),
    mock_label: stats.mock_label ?? null,
  };
}

function persistRefreshSummary(providerId, stats) {
  const recordedAt = new Date().toISOString();
  const source = stats.is_mock ? 'official_api_mock' : 'official_api';
  const model = stats.is_mock ? '仅开发测试数据 · OpenRouter 额度刷新' : 'OpenRouter 额度刷新';
  const requestId = `openrouter:${providerId}:${stats.is_mock ? 'mock:' : ''}credits:${todayStamp()}`;
  const costUsd = Number(stats.key?.usage_daily ?? 0) || Number(stats.credits?.total_usage ?? 0) || 0;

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
    cost_amount: costUsd,
    cost_usd: costUsd,
    currency: 'USD',
    raw_usage_json: {
      marker: stats.is_mock ? '仅开发测试数据' : 'OpenRouter 官方额度刷新',
      credits: stats.credits,
      key: stats.key,
    },
    occurred_at: recordedAt,
    recorded_at: recordedAt,
  });
}

function markRefreshError(providerId, error) {
  const normalized = normalizeOpenRouterError(error);
  updateProviderLastRefresh(providerId, {
    last_refresh_at: new Date().toISOString(),
    last_status: 'error',
    last_error: normalized.message,
  });
  return normalized;
}

export async function testOpenRouterAccount(providerId) {
  try {
    const account = getOpenRouterAccount(providerId);
    const result = await testOpenRouterConnection(account);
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
      throw normalizeOpenRouterError(markError);
    }
  }
}

export async function refreshOpenRouterAccount(providerId, options = {}) {
  const mock = Boolean(options.mock);
  try {
    const account = getOpenRouterAccount(providerId, { requireKey: !mock });
    const stats = mock ? createMockOpenRouterStats(account) : await refreshOpenRouterStats(account);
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
      throw normalizeOpenRouterError(markError);
    }
  }
}

export async function refreshAllOpenRouterAccounts(options = {}) {
  const accounts = getProviderAccountsForRefresh('openrouter');
  const results = [];

  for (const account of accounts) {
    try {
      const data = await refreshOpenRouterAccount(account.id, options);
      results.push({ provider_account_id: account.id, ok: true, data });
    } catch (error) {
      const normalized = normalizeOpenRouterError(error);
      results.push({ provider_account_id: account.id, ok: false, error: normalized.message });
    }
  }

  return results;
}
