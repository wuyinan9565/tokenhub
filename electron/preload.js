const { contextBridge, ipcRenderer } = require('electron');

async function invoke(channel, ...args) {
  try {
    const response = await ipcRenderer.invoke(channel, ...args);
    if (!response?.ok) throw new Error(response?.error || '操作失败，请重试');
    return response.data;
  } catch (error) {
    const message = error instanceof Error ? error.message : '操作失败，请重试';
    throw new Error(message);
  }
}

contextBridge.exposeInMainWorld('tokenhub', Object.freeze({
  providers: Object.freeze({
    list: () => invoke('providers:list'),
    create: (data) => invoke('providers:create', data),
    update: (id, data) => invoke('providers:update', id, data),
    remove: (id) => invoke('providers:remove', id),
  }),
  budgets: Object.freeze({
    list: () => invoke('budgets:list'),
    save: (data) => invoke('budgets:save', data),
  }),
  budget: Object.freeze({
    checkNow: () => invoke('budget:check-now'),
    getSummary: () => invoke('budget:get-summary'),
  }),
  alerts: Object.freeze({
    list: () => invoke('alerts:list'),
    markRead: (id) => invoke('alerts:mark-read', id),
  }),
  usage: Object.freeze({
    list: (filters = {}) => invoke('usage:list', filters),
  }),
  openai: Object.freeze({
    testConnection: (providerId) => invoke('openai:test-connection', providerId),
    refresh: (providerId) => invoke('openai:refresh', providerId),
    refreshAll: () => invoke('openai:refresh-all'),
    mockRefresh: (providerId) => invoke('openai:mock-refresh', providerId),
  }),
  openrouter: Object.freeze({
    testConnection: (providerId) => invoke('openrouter:test-connection', providerId),
    refresh: (providerId) => invoke('openrouter:refresh', providerId),
    refreshAll: () => invoke('openrouter:refresh-all'),
    mockRefresh: (providerId) => invoke('openrouter:mock-refresh', providerId),
  }),
  deepseek: Object.freeze({
    testConnection: (providerId) => invoke('deepseek:test-connection', providerId),
    refresh: (providerId) => invoke('deepseek:refresh', providerId),
    refreshAll: () => invoke('deepseek:refresh-all'),
    mockRefresh: (providerId) => invoke('deepseek:mock-refresh', providerId),
  }),
  platforms: Object.freeze({
    refreshAll: () => invoke('platforms:refresh-all'),
  }),
  scheduler: Object.freeze({
    getStatus: () => invoke('scheduler:get-status'),
    setInterval: (value) => invoke('scheduler:set-interval', value),
    start: () => invoke('scheduler:start'),
    stop: () => invoke('scheduler:stop'),
    refreshNow: () => invoke('scheduler:refresh-now'),
  }),
  startup: Object.freeze({
    getStatus: () => invoke('startup:get-status'),
    savePreferences: (updates) => invoke('startup:save-preferences', updates),
  }),
  proxy: Object.freeze({
    start: () => invoke('proxy:start'),
    stop: () => invoke('proxy:stop'),
    status: () => invoke('proxy:status'),
    setConfig: (config) => invoke('proxy:set-config', config),
    getConfig: () => invoke('proxy:get-config'),
    getTodayStats: () => invoke('proxy:get-today-stats'),
    getRecentLogs: () => invoke('proxy:get-recent-logs'),
    mockChatCompletion: () => invoke('proxy:mock-chat-completion'),
  }),
  settings: Object.freeze({
    getAppInfo: () => invoke('settings:get-app-info'),
    savePreferences: (data) => invoke('settings:save-preferences', data),
  }),
}));
