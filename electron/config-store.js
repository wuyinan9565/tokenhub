import fs from 'node:fs';
import path from 'node:path';

const DEFAULT_CONFIG = Object.freeze({
  refreshInterval: '15',
  proxyPort: 8787,
  defaultProxyProvider: 'openai',
  saveRequestSummary: false,
  autoLaunch: false,
  launchMinimized: false,
});
const ALLOWED_INTERVALS = new Set(['manual', '5', '15', '30', '60']);
const ALLOWED_PROXY_PROVIDERS = new Set(['openai', 'openrouter', 'deepseek', 'openai-compatible', 'qwen', 'doubao']);

function normalizePort(value) {
  const port = Number(value);
  if (!Number.isInteger(port) || port < 1024 || port > 65535) {
    throw new Error('代理端口必须是 1024 到 65535 之间的整数');
  }
  return port;
}

function normalizeConfig(saved = {}) {
  const refreshInterval = ALLOWED_INTERVALS.has(String(saved.refreshInterval))
    ? String(saved.refreshInterval)
    : DEFAULT_CONFIG.refreshInterval;
  const defaultProxyProvider = ALLOWED_PROXY_PROVIDERS.has(String(saved.defaultProxyProvider))
    ? String(saved.defaultProxyProvider)
    : DEFAULT_CONFIG.defaultProxyProvider;

  let proxyPort = DEFAULT_CONFIG.proxyPort;
  try {
    proxyPort = normalizePort(saved.proxyPort ?? DEFAULT_CONFIG.proxyPort);
  } catch {
    proxyPort = DEFAULT_CONFIG.proxyPort;
  }

  return {
    refreshInterval,
    proxyPort,
    defaultProxyProvider,
    saveRequestSummary: saved.saveRequestSummary === true,
    autoLaunch: saved.autoLaunch === true,
    launchMinimized: saved.launchMinimized === true,
  };
}

export function readLocalConfig(configPath) {
  try {
    if (!fs.existsSync(configPath)) return normalizeConfig(DEFAULT_CONFIG);
    const saved = JSON.parse(fs.readFileSync(configPath, 'utf8'));
    return normalizeConfig(saved);
  } catch {
    return normalizeConfig(DEFAULT_CONFIG);
  }
}

export function saveLocalConfig(configPath, updates) {
  const current = readLocalConfig(configPath);
  const nextConfig = { ...current };

  if (Object.hasOwn(updates ?? {}, 'refreshInterval')) {
    const refreshInterval = String(updates.refreshInterval ?? '');
    if (!ALLOWED_INTERVALS.has(refreshInterval)) throw new Error('刷新频率设置无效');
    nextConfig.refreshInterval = refreshInterval;
  }

  if (Object.hasOwn(updates ?? {}, 'proxyPort')) {
    nextConfig.proxyPort = normalizePort(updates.proxyPort);
  }

  if (Object.hasOwn(updates ?? {}, 'defaultProxyProvider')) {
    const defaultProxyProvider = String(updates.defaultProxyProvider ?? '');
    if (!ALLOWED_PROXY_PROVIDERS.has(defaultProxyProvider)) throw new Error('请先选择默认代理平台。');
    nextConfig.defaultProxyProvider = defaultProxyProvider;
  }

  if (Object.hasOwn(updates ?? {}, 'saveRequestSummary')) {
    nextConfig.saveRequestSummary = updates.saveRequestSummary === true;
  }

  if (Object.hasOwn(updates ?? {}, 'autoLaunch')) {
    nextConfig.autoLaunch = updates.autoLaunch === true;
  }

  if (Object.hasOwn(updates ?? {}, 'launchMinimized')) {
    nextConfig.launchMinimized = updates.launchMinimized === true;
  }

  fs.mkdirSync(path.dirname(configPath), { recursive: true });
  fs.writeFileSync(configPath, JSON.stringify(nextConfig, null, 2), { encoding: 'utf8', mode: 0o600 });
  return nextConfig;
}

export function getAllowedProxyProviders() {
  return [...ALLOWED_PROXY_PROVIDERS];
}
