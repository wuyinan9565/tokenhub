import { Menu, Notification, Tray, nativeImage } from 'electron';
import fs from 'node:fs';
import path from 'node:path';

function formatSpend(summary) {
  const usd = Number(summary?.cost_usd ?? 0);
  const cny = Number(summary?.cost_cny ?? 0);
  const parts = [];
  if (usd > 0) parts.push(`$${usd.toFixed(2)}`);
  if (cny > 0) parts.push(`¥${cny.toFixed(2)}`);
  return parts.length ? `今日花费：${parts.join(' / ')}` : '今日暂无花费记录';
}

function loadTrayImage(iconPath) {
  try {
    if (iconPath && fs.existsSync(iconPath)) {
      const image = nativeImage.createFromPath(iconPath);
      if (!image.isEmpty()) return image.resize({ width: 16, height: 16 });
    }
  } catch {
    // fall through to empty image
  }
  return nativeImage.createEmpty();
}

export function createTray({
  iconPath,
  showWindow,
  refreshNow,
  proxyServer,
  getTodaySpend,
  getStartupStatus,
  toggleAutoLaunch,
  quitApp,
}) {
  try {
    const tray = new Tray(loadTrayImage(iconPath ?? path.join(process.cwd(), 'build', 'icon.png')));
    tray.setToolTip('TokenHub - AI API 油表');

    const notifyFailure = (body) => {
      if (!Notification.isSupported()) return;
      new Notification({ title: 'TokenHub 操作失败', body }).show();
    };

    const runAction = async (action, failureMessage, rebuildMenu) => {
      try {
        await action?.();
      } catch {
        notifyFailure(failureMessage);
      } finally {
        rebuildMenu();
      }
    };

    const rebuildMenu = () => {
      const proxyStatus = proxyServer.status();
      const startupStatus = getStartupStatus?.() || { supported: false, autoLaunch: false };
      const proxyMenuItem = proxyStatus.running
        ? {
            label: '停止本地代理',
            click: () => runAction(() => proxyServer.stop(), '停止本地代理失败，请在主窗口中查看原因。', rebuildMenu),
          }
        : {
            label: '启动本地代理',
            click: () => runAction(() => proxyServer.start(), '启动本地代理失败，请检查端口和平台配置。', rebuildMenu),
          };
      const template = [
        { label: '打开 TokenHub', click: showWindow },
        {
          label: '立即刷新全部平台',
          click: () => runAction(refreshNow, '刷新全部平台失败，请在主窗口中查看平台状态。', rebuildMenu),
        },
        { type: 'separator' },
        proxyMenuItem,
        {
          label: startupStatus.supported
            ? `开机自启动：${startupStatus.autoLaunch ? '开启' : '关闭'}`
            : '开机自启动：不支持',
          enabled: startupStatus.supported,
          click: () => runAction(toggleAutoLaunch, '开机自启动设置失败，请在设置页重试。', rebuildMenu),
        },
        { type: 'separator' },
        {
          label: formatSpend(getTodaySpend?.()),
          enabled: false,
        },
        { type: 'separator' },
        { label: '退出', click: quitApp },
      ];
      tray.setContextMenu(Menu.buildFromTemplate(template));
    };

    tray.on('click', showWindow);
    rebuildMenu();
    return {
      tray,
      update: rebuildMenu,
      destroy: () => tray.destroy(),
    };
  } catch {
    return {
      tray: null,
      error: '系统托盘创建失败，不影响主窗口使用。',
      update: () => {},
      destroy: () => {},
    };
  }
}
