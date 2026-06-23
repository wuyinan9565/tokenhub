import { app } from 'electron';
import { readLocalConfig, saveLocalConfig } from './config-store.js';

function isAutoLaunchSupported() {
  return process.platform === 'win32'
    && typeof app.setLoginItemSettings === 'function'
    && typeof app.getLoginItemSettings === 'function';
}

function loginItemOptions({ enabled, launchMinimized }) {
  const args = [];
  if (!app.isPackaged) args.push(app.getAppPath());
  if (enabled || launchMinimized) args.push('--hidden');

  return {
    openAtLogin: Boolean(enabled),
    path: process.execPath,
    args,
  };
}

function getSystemLoginStatus(preferences) {
  if (!isAutoLaunchSupported()) return { openAtLogin: false };
  try {
    return app.getLoginItemSettings(loginItemOptions({
      enabled: preferences.autoLaunch,
      launchMinimized: preferences.launchMinimized,
    }));
  } catch {
    return { openAtLogin: false };
  }
}

export function getStartupStatus(configPath) {
  const preferences = readLocalConfig(configPath);
  const supported = isAutoLaunchSupported();
  const systemStatus = getSystemLoginStatus(preferences);

  return {
    supported,
    autoLaunch: preferences.autoLaunch === true,
    launchMinimized: preferences.launchMinimized === true,
    systemOpenAtLogin: systemStatus.openAtLogin === true,
    message: supported
      ? '开机自启动设置可用。'
      : '当前系统暂不支持开机自启动设置。',
  };
}

export function syncAutoLaunchFromConfig(configPath) {
  const preferences = readLocalConfig(configPath);
  if (!isAutoLaunchSupported()) return getStartupStatus(configPath);

  app.setLoginItemSettings(loginItemOptions({
    enabled: preferences.autoLaunch,
    launchMinimized: preferences.launchMinimized,
  }));
  return getStartupStatus(configPath);
}

export function saveStartupPreferences(configPath, updates = {}) {
  const current = readLocalConfig(configPath);
  const nextAutoLaunch = Object.hasOwn(updates, 'autoLaunch')
    ? updates.autoLaunch === true
    : current.autoLaunch === true;

  if (nextAutoLaunch && !isAutoLaunchSupported()) {
    throw new Error('当前系统暂不支持开机自启动设置。');
  }

  const preferences = saveLocalConfig(configPath, {
    autoLaunch: Object.hasOwn(updates, 'autoLaunch') ? updates.autoLaunch === true : current.autoLaunch,
    launchMinimized: Object.hasOwn(updates, 'launchMinimized') ? updates.launchMinimized === true : current.launchMinimized,
  });

  const startup = syncAutoLaunchFromConfig(configPath);
  return { preferences, startup };
}
