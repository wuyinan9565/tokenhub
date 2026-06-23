import { app, BrowserWindow } from 'electron';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { initializeDatabase, closeDatabase, getUsageSummary } from '../src/db/database.js';
import { registerIpcHandlers } from './ipc.js';
import { createScheduler } from './scheduler.js';
import { refreshAllSupportedAccounts } from './platform-refresh.js';
import { createProxyServer } from './proxy-server.js';
import { checkBudgets } from './budget-service.js';
import { createTray } from './tray.js';
import { readLocalConfig } from './config-store.js';
import { getStartupStatus, saveStartupPreferences, syncAutoLaunchFromConfig } from './startup.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
let mainWindow;
let databasePath = '';
let scheduler;
let proxyServer;
let trayController;
let isQuitting = false;

function showMainWindow() {
  if (!mainWindow) return;
  if (mainWindow.isMinimized()) mainWindow.restore();
  mainWindow.show();
  mainWindow.focus();
}

function shouldStartHidden(configPath) {
  const preferences = readLocalConfig(configPath);
  return preferences.launchMinimized === true || process.argv.includes('--hidden');
}

function createWindow({ startHidden = false } = {}) {
  mainWindow = new BrowserWindow({
    width: 1280,
    height: 820,
    minWidth: 980,
    minHeight: 680,
    backgroundColor: '#f3f6f8',
    title: 'TokenHub - 多模型 API 成本监控器',
    show: false,
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });

  const rendererUrl = process.env.ELECTRON_RENDERER_URL;
  if (rendererUrl) {
    mainWindow.loadURL(rendererUrl);
  } else {
    mainWindow.loadFile(path.join(__dirname, '..', 'dist', 'index.html'));
  }

  mainWindow.on('close', (event) => {
    if (isQuitting) return;
    event.preventDefault();
    mainWindow.hide();
  });

  mainWindow.once('ready-to-show', () => {
    if (!startHidden) showMainWindow();
  });
}

app.whenReady().then(() => {
  databasePath = path.join(app.getPath('userData'), 'tokenhub.db');
  const configPath = path.join(app.getPath('userData'), 'local-config.json');
  const startHidden = shouldStartHidden(configPath);
  initializeDatabase(databasePath);
  proxyServer = createProxyServer({ configPath });
  syncAutoLaunchFromConfig(configPath);
  scheduler = createScheduler({
    configPath,
    refreshAllProviders: () => refreshAllSupportedAccounts(),
    checkBudgets,
  });
  registerIpcHandlers({
    databasePath,
    configPath,
    scheduler,
    proxyServer,
    getStartupStatus: () => getStartupStatus(configPath),
    saveStartupPreferences: (updates) => saveStartupPreferences(configPath, updates),
  });
  scheduler.start();

  createWindow({ startHidden });
  trayController = createTray({
    iconPath: path.join(__dirname, '..', 'build', 'icon.png'),
    showWindow: showMainWindow,
    refreshNow: () => scheduler.refreshNow(),
    proxyServer,
    getTodaySpend: () => getUsageSummary({ range: 'today' }),
    getStartupStatus: () => getStartupStatus(configPath),
    toggleAutoLaunch: () => {
      const status = getStartupStatus(configPath);
      return saveStartupPreferences(configPath, { autoLaunch: !status.autoLaunch });
    },
    quitApp: () => {
      isQuitting = true;
      app.quit();
    },
  });

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow({ startHidden: false });
    showMainWindow();
  });
});

app.on('window-all-closed', () => {
  if (isQuitting && process.platform !== 'darwin') app.quit();
});

app.on('before-quit', () => {
  isQuitting = true;
  scheduler?.stop?.();
  proxyServer?.stop?.();
  trayController?.destroy?.();
  closeDatabase();
});
