import { addAlert, findAlertByDedupe } from '../src/db/database.js';
import { getBudgetPeriodKey } from '../src/services/budget-checker.js';
import { readLocalConfig, saveLocalConfig } from './config-store.js';

const MIN_AUTO_REFRESH_MINUTES = 5;

function intervalLabel(value) {
  return value === 'manual' ? '已关闭' : `${value} 分钟`;
}

export function createScheduler({ configPath, refreshAllProviders, checkBudgets }) {
  let timer = null;
  let nextRefreshAt = null;
  let lastRefreshAt = null;
  let lastError = null;
  let refreshing = false;

  function getIntervalMinutes() {
    const config = readLocalConfig(configPath);
    if (config.refreshInterval === 'manual') return null;
    return Math.max(Number(config.refreshInterval) || 15, MIN_AUTO_REFRESH_MINUTES);
  }

  function getStatus() {
    const config = readLocalConfig(configPath);
    return {
      running: Boolean(timer),
      refreshInterval: config.refreshInterval,
      label: intervalLabel(config.refreshInterval),
      nextRefreshAt,
      lastRefreshAt,
      lastError,
      refreshing,
    };
  }

  function writeAutoRefreshAlert(message) {
    const periodKey = getBudgetPeriodKey('daily');
    const existing = findAlertByDedupe({
      budget_rule_id: null,
      type: 'auto_refresh_error',
      level: 'warning',
      period_key: periodKey,
    });
    if (existing) return;
    addAlert({
      budget_rule_id: null,
      type: 'auto_refresh_error',
      provider_name: '自动刷新',
      period_key: periodKey,
      level: 'warning',
      title: '自动刷新失败',
      message,
      is_read: false,
      triggered_at: new Date().toISOString(),
    });
  }

  async function refreshNow({ fromTimer = false } = {}) {
    if (refreshing) return { skipped: true, reason: '刷新正在进行中', status: getStatus() };
    refreshing = true;
    lastError = null;
    try {
      const results = await refreshAllProviders();
      await checkBudgets?.({ notify: fromTimer });
      lastRefreshAt = new Date().toISOString();
      return { ok: true, results, status: getStatus() };
    } catch {
      lastError = '自动刷新失败，请检查平台配置或网络状态。';
      writeAutoRefreshAlert(lastError);
      return { ok: false, error: lastError, status: getStatus() };
    } finally {
      refreshing = false;
    }
  }

  function stop() {
    if (timer) clearInterval(timer);
    timer = null;
    nextRefreshAt = null;
    return getStatus();
  }

  function startInternal() {
    const minutes = getIntervalMinutes();
    if (!minutes) {
      stop();
      return getStatus();
    }

    const intervalMs = minutes * 60 * 1000;
    if (timer) clearInterval(timer);
    nextRefreshAt = new Date(Date.now() + intervalMs).toISOString();
    timer = setInterval(async () => {
      nextRefreshAt = new Date(Date.now() + intervalMs).toISOString();
      await refreshNow({ fromTimer: true });
    }, intervalMs);
    return getStatus();
  }

  function start() {
    if (timer) throw new Error('自动刷新已经在运行中。');
    return startInternal();
  }

  function reload() {
    stop();
    return startInternal();
  }

  function setIntervalValue(value) {
    const preferences = saveLocalConfig(configPath, { refreshInterval: value });
    reload();
    return { preferences, status: getStatus() };
  }

  return {
    start,
    stop,
    reload,
    getStatus,
    setInterval: setIntervalValue,
    refreshNow,
  };
}
