import { app, ipcMain } from 'electron';
import {
  addProviderAccount,
  deleteProviderAccount,
  getBudgetRules,
  getAlerts,
  getProviderAccounts,
  getUsageRecords,
  markAlertRead,
  saveBudgetRule,
  updateProviderAccount,
} from '../src/db/database.js';
import { encryptApiKey, getSecureStorageStatus, maskApiKey } from './secure-store.js';
import { readLocalConfig, saveLocalConfig } from './config-store.js';
import {
  refreshAllOpenAIAccounts,
  refreshOpenAIAccount,
  testOpenAIAccount,
} from './openai-service.js';
import {
  refreshAllOpenRouterAccounts,
  refreshOpenRouterAccount,
  testOpenRouterAccount,
} from './openrouter-service.js';
import {
  refreshAllDeepSeekAccounts,
  refreshDeepSeekAccount,
  testDeepSeekAccount,
} from './deepseek-service.js';
import { refreshAllSupportedAccounts } from './platform-refresh.js';
import { checkBudgets, getBudgetSummary } from './budget-service.js';

const PROVIDER_TYPES = new Set([
  'openai', 'openrouter', 'deepseek', 'openai-compatible',
  'qwen', 'doubao', 'gemini', 'other',
]);
const MONITOR_MODES = new Set(['official_api', 'local_proxy', 'manual']);
const BUDGET_PERIODS = new Set(['daily', 'monthly']);
const CURRENCIES = new Set(['USD', 'CNY']);

function text(value, maxLength = 160) {
  return String(value ?? '').trim().slice(0, maxLength);
}

function publicError(error, fallback) {
  const message = error instanceof Error ? error.message : '';
  return /[\u3400-\u9fff]/u.test(message) ? message : fallback;
}

function handle(channel, fallbackMessage, handler) {
  ipcMain.handle(channel, async (_event, ...args) => {
    try {
      return { ok: true, data: await handler(...args) };
    } catch (error) {
      return { ok: false, error: publicError(error, fallbackMessage) };
    }
  });
}

function normalizeProvider(data, { update = false } = {}) {
  if (!data || typeof data !== 'object') throw new Error('平台配置格式无效');
  const providerType = text(data.provider_type, 40);
  const displayName = text(data.display_name, 80);
  const monitorMode = text(data.monitor_mode, 40);
  const baseUrl = text(data.base_url, 500);
  const apiKey = text(data.api_key, 1000);

  if (!update && !PROVIDER_TYPES.has(providerType)) throw new Error('请选择有效的平台类型');
  if (!displayName) throw new Error('请输入平台显示名称');
  if (!MONITOR_MODES.has(monitorMode)) throw new Error('请选择有效的监控模式');
  if (baseUrl) {
    try {
      const parsed = new URL(baseUrl);
      if (!['http:', 'https:'].includes(parsed.protocol)) throw new Error();
    } catch {
      throw new Error('Base URL 必须是有效的 HTTP 或 HTTPS 地址');
    }
  }

  const encrypted = apiKey ? encryptApiKey(apiKey) : null;
  return {
    provider_type: providerType,
    display_name: displayName,
    base_url: baseUrl || null,
    monitor_mode: monitorMode,
    is_enabled: data.is_enabled !== false,
    api_key_encrypted: encrypted,
    masked_api_key: apiKey ? maskApiKey(apiKey) : null,
  };
}

function normalizeBudget(data) {
  if (!data || typeof data !== 'object') throw new Error('预算规则格式无效');
  const period = text(data.period, 20);
  const currency = text(data.currency, 10);
  const amount = Number(data.limit_amount);
  const warningPercent = Number(data.warning_percent ?? 80);
  if (!BUDGET_PERIODS.has(period)) throw new Error('请选择每日或每月预算');
  if (!CURRENCIES.has(currency)) throw new Error('预算币种仅支持 USD 或 CNY');
  if (!Number.isFinite(amount) || amount <= 0) throw new Error('预算金额必须大于 0');
  if (!Number.isInteger(warningPercent) || warningPercent < 1 || warningPercent > 100) {
    throw new Error('提醒阈值必须是 1 到 100 之间的整数');
  }
  return {
    id: data.id ? Number(data.id) : null,
    provider_account_id: data.provider_account_id ? Number(data.provider_account_id) : null,
    name: text(data.name, 100) || '预算规则',
    period,
    limit_amount: amount,
    currency,
    warning_percent: warningPercent,
    is_enabled: data.is_enabled !== false,
  };
}

function providerId(value) {
  const id = Number(value);
  if (!Number.isInteger(id) || id <= 0) throw new Error('平台编号无效');
  return id;
}

function alertId(value) {
  const id = Number(value);
  if (!Number.isInteger(id) || id <= 0) throw new Error('提醒编号无效');
  return id;
}

export function registerIpcHandlers({
  databasePath,
  configPath,
  scheduler,
  proxyServer,
  getStartupStatus,
  saveStartupPreferences,
}) {
  handle('providers:list', '读取平台列表失败', () => getProviderAccounts());
  handle('providers:create', '保存平台失败，请检查填写内容', (data) => {
    const normalized = normalizeProvider(data);
    return addProviderAccount(normalized);
  });
  handle('providers:update', '更新平台失败，请检查填写内容', (id, data) => {
    if (!Number.isInteger(Number(id)) || Number(id) <= 0) throw new Error('平台编号无效');
    const normalized = normalizeProvider(data, { update: true });
    return updateProviderAccount(Number(id), normalized);
  });
  handle('providers:remove', '删除平台失败', (id) => {
    if (!Number.isInteger(Number(id)) || Number(id) <= 0) throw new Error('平台编号无效');
    return deleteProviderAccount(Number(id));
  });

  handle('budgets:list', '读取预算规则失败', () => getBudgetRules());
  handle('budgets:save', '保存预算规则失败，请检查填写内容', (data) => saveBudgetRule(normalizeBudget(data)));
  handle('budget:check-now', '预算检查失败', () => checkBudgets({ notify: true }));
  handle('budget:get-summary', '读取预算概览失败', () => getBudgetSummary());
  handle('alerts:list', '读取提醒记录失败', () => getAlerts());
  handle('alerts:mark-read', '标记提醒失败', (id) => markAlertRead(alertId(id)));

  handle('usage:list', '读取用量记录失败', (filters = {}) => getUsageRecords({
    range: ['today', 'month', 'all'].includes(filters?.range) ? filters.range : 'all',
    provider_account_id: filters?.provider_account_id ? Number(filters.provider_account_id) : null,
    source: ['official_api', 'local_proxy', 'official_api_mock', 'local_proxy_mock'].includes(filters?.source) ? filters.source : null,
    limit: Number(filters?.limit) || 200,
  }));

  handle('openai:test-connection', 'OpenAI 连接测试失败', (id) => testOpenAIAccount(providerId(id)));
  handle('openai:refresh', 'OpenAI 刷新失败', (id) => refreshOpenAIAccount(providerId(id)));
  handle('openai:refresh-all', 'OpenAI 刷新失败', () => refreshAllOpenAIAccounts());
  handle('openai:mock-refresh', 'OpenAI Mock 刷新失败', (id) => refreshOpenAIAccount(providerId(id), { mock: true }));
  handle('openrouter:test-connection', 'OpenRouter 连接测试失败', (id) => testOpenRouterAccount(providerId(id)));
  handle('openrouter:refresh', 'OpenRouter 刷新失败', (id) => refreshOpenRouterAccount(providerId(id)));
  handle('openrouter:refresh-all', 'OpenRouter 刷新失败', () => refreshAllOpenRouterAccounts());
  handle('openrouter:mock-refresh', 'OpenRouter Mock 刷新失败', (id) => refreshOpenRouterAccount(providerId(id), { mock: true }));
  handle('deepseek:test-connection', 'DeepSeek 连接测试失败', (id) => testDeepSeekAccount(providerId(id)));
  handle('deepseek:refresh', 'DeepSeek 刷新失败', (id) => refreshDeepSeekAccount(providerId(id)));
  handle('deepseek:refresh-all', 'DeepSeek 刷新失败', () => refreshAllDeepSeekAccounts());
  handle('deepseek:mock-refresh', 'DeepSeek Mock 刷新失败', (id) => refreshDeepSeekAccount(providerId(id), { mock: true }));
  handle('platforms:refresh-all', '刷新全部平台失败', () => refreshAllSupportedAccounts());
  handle('scheduler:get-status', '读取自动刷新状态失败', () => scheduler.getStatus());
  handle('scheduler:set-interval', '设置自动刷新频率失败', (value) => scheduler.setInterval(value));
  handle('scheduler:start', '启动自动刷新失败', () => scheduler.start());
  handle('scheduler:stop', '停止自动刷新失败', () => scheduler.stop());
  handle('scheduler:refresh-now', '立即刷新失败', () => scheduler.refreshNow());
  handle('startup:get-status', '读取启动设置失败', () => getStartupStatus());
  handle('startup:save-preferences', '保存启动设置失败', (updates) => saveStartupPreferences(updates));

  handle('proxy:start', '启动本地代理失败', () => proxyServer.start());
  handle('proxy:stop', '停止本地代理失败', () => proxyServer.stop());
  handle('proxy:status', '读取本地代理状态失败', () => proxyServer.status());
  handle('proxy:get-config', '读取本地代理配置失败', () => proxyServer.getConfig());
  handle('proxy:set-config', '保存本地代理配置失败', (config) => proxyServer.setConfig(config));
  handle('proxy:get-today-stats', '读取本地代理统计失败', () => proxyServer.getTodayStats());
  handle('proxy:get-recent-logs', '读取本地代理日志失败', () => proxyServer.getRecentLogs());
  handle('proxy:mock-chat-completion', '写入本地代理 Mock 数据失败', () => proxyServer.mockChatCompletion());

  handle('settings:get-app-info', '读取应用信息失败', () => ({
    name: 'TokenHub',
    version: app.getVersion(),
    databasePath,
    secureStorage: getSecureStorageStatus(),
    preferences: readLocalConfig(configPath),
    startup: getStartupStatus(),
  }));
  handle('settings:save-preferences', '保存设置失败', async (updates) => {
    const hasProxyUpdate = ['proxyPort', 'defaultProxyProvider', 'saveRequestSummary']
      .some((key) => Object.hasOwn(updates ?? {}, key));
    const hasStartupUpdate = ['autoLaunch', 'launchMinimized']
      .some((key) => Object.hasOwn(updates ?? {}, key));
    if (hasStartupUpdate) {
      return saveStartupPreferences(updates).preferences;
    }
    const preferences = hasProxyUpdate
      ? await proxyServer.setConfig(updates)
      : saveLocalConfig(configPath, updates);
    scheduler?.reload?.();
    return preferences;
  });
}
