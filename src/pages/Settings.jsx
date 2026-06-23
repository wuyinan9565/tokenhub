import { useEffect, useState } from 'react';
import ErrorMessage from '../components/ErrorMessage.jsx';
import StatusBadge from '../components/StatusBadge.jsx';

const refreshOptions = [
  ['manual', '手动'],
  ['5', '5 分钟'],
  ['15', '15 分钟'],
  ['30', '30 分钟'],
  ['60', '60 分钟'],
];

const proxyProviderOptions = [
  ['openai', 'OpenAI'],
  ['openrouter', 'OpenRouter'],
  ['deepseek', 'DeepSeek'],
  ['openai-compatible', 'OpenAI-Compatible'],
  ['qwen', '通义千问'],
  ['doubao', '豆包'],
];

export default function Settings() {
  const [appInfo, setAppInfo] = useState({
    name: 'TokenHub',
    version: '—',
    databasePath: '正在读取…',
    secureStorage: { available: false, message: '检查中' },
    preferences: {
      refreshInterval: 'manual',
      proxyPort: 8787,
      defaultProxyProvider: 'openai',
      saveRequestSummary: false,
      autoLaunch: false,
      launchMinimized: false,
    },
    startup: {
      supported: false,
      autoLaunch: false,
      launchMinimized: false,
      message: '检查中',
    },
  });
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [schedulerStatus, setSchedulerStatus] = useState({ label: '读取中', running: false });

  useEffect(() => {
    if (!window.tokenhub) {
      setError('请通过 Electron 桌面窗口打开 TokenHub。');
      return;
    }
    Promise.all([
      window.tokenhub.settings.getAppInfo(),
      window.tokenhub.scheduler.getStatus(),
    ]).then(([info, status]) => {
      setAppInfo(info);
      setSchedulerStatus(status);
    }).catch((requestError) => setError(requestError.message));
  }, []);

  async function saveRefreshInterval(event) {
    const refreshInterval = event.target.value;
    setAppInfo((current) => ({ ...current, preferences: { ...current.preferences, refreshInterval } }));
    try {
      const result = await window.tokenhub.scheduler.setInterval(refreshInterval);
      const preferences = result.preferences;
      setAppInfo((current) => ({ ...current, preferences }));
      setSchedulerStatus(result.status);
      setNotice(refreshInterval === 'manual' ? '刷新频率已保存。当前为手动刷新。' : '刷新频率已保存。TokenHub 会按该频率执行基础官方平台刷新。');
      setError('');
    } catch (requestError) {
      setError(requestError.message);
    }
  }

  async function saveProxyPreference(updates) {
    setAppInfo((current) => ({ ...current, preferences: { ...current.preferences, ...updates } }));
    try {
      const preferences = await window.tokenhub.settings.savePreferences(updates);
      setAppInfo((current) => ({ ...current, preferences }));
      setNotice('本地代理设置已保存。');
      setError('');
    } catch (requestError) {
      setError(requestError.message);
    }
  }

  async function saveStartupPreference(updates) {
    const nextPreferences = { ...appInfo.preferences, ...updates };
    setAppInfo((current) => ({ ...current, preferences: nextPreferences }));
    try {
      const result = await window.tokenhub.startup.savePreferences(updates);
      setAppInfo((current) => ({
        ...current,
        preferences: result.preferences,
        startup: result.startup,
      }));
      setNotice('启动设置已保存。');
      setError('');
    } catch (requestError) {
      setAppInfo((current) => ({ ...current, preferences: appInfo.preferences }));
      setError(requestError.message || '启动设置保存失败。');
    }
  }

  return (
    <div className="page">
      <header className="page-header"><div><p className="eyebrow">偏好</p><h1>设置</h1><p>查看本机数据位置与安全状态，管理基础偏好。</p></div><StatusBadge label={`v${appInfo.version}`} status="info" /></header>
      {error && <ErrorMessage title="读取设置失败" message={error} />}
      {notice && <div className="success-message" role="status">{notice}</div>}
      <section className="settings-list panel">
        <div className="setting-row"><div><strong>应用名称</strong><span>Windows 桌面端成本监控工具</span></div><b>{appInfo.name}</b></div>
        <div className="setting-row"><div><strong>当前版本</strong><span>本地安装版本</span></div><b>{appInfo.version}</b></div>
        <div className="setting-row database-setting"><div><strong>数据库存储位置</strong><span title={appInfo.databasePath}>{appInfo.databasePath}</span></div><StatusBadge label="本机 SQLite" status="success" /></div>
        <div className="setting-row"><div><strong>密钥加密</strong><span>{appInfo.secureStorage.message}</span></div><StatusBadge label={appInfo.secureStorage.available ? '可用' : '不可用'} status={appInfo.secureStorage.available ? 'success' : 'muted'} /></div>
        <div className="setting-row"><div><strong>刷新频率</strong><span>当前刷新频率：{schedulerStatus.label || '读取中'}。自动刷新只会刷新已启用的 OpenAI、OpenRouter 和 DeepSeek 平台。</span></div><select className="settings-select" value={appInfo.preferences.refreshInterval} onChange={saveRefreshInterval}>{refreshOptions.map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></div>
        <div className="setting-row"><div><strong>开机自启动</strong><span>{appInfo.startup?.supported ? '开启后，TokenHub 会在 Windows 登录后自动启动，并默认进入托盘。' : appInfo.startup?.message || '当前系统暂不支持开机自启动设置。'}</span></div><label className="check-field"><input type="checkbox" checked={appInfo.preferences.autoLaunch === true} disabled={!appInfo.startup?.supported} onChange={(event) => saveStartupPreference({ autoLaunch: event.target.checked })} /><span>{appInfo.preferences.autoLaunch ? '已开启' : '已关闭'}</span></label></div>
        <div className="setting-row"><div><strong>启动后最小化到托盘</strong><span>开启后启动时不弹出主窗口，可从系统托盘打开 TokenHub。默认关闭，避免找不到软件。</span></div><label className="check-field"><input type="checkbox" checked={appInfo.preferences.launchMinimized === true} onChange={(event) => saveStartupPreference({ launchMinimized: event.target.checked })} /><span>{appInfo.preferences.launchMinimized ? '已开启' : '已关闭'}</span></label></div>
        <div className="setting-row"><div><strong>本地代理端口</strong><span>默认监听 127.0.0.1，不会默认暴露到局域网</span></div><input className="settings-select" type="number" min="1024" max="65535" value={appInfo.preferences.proxyPort} onChange={(event) => saveProxyPreference({ proxyPort: Number(event.target.value) })} /></div>
        <div className="setting-row"><div><strong>默认代理平台</strong><span>本地代理第一版所有请求都转发到该平台</span></div><select className="settings-select" value={appInfo.preferences.defaultProxyProvider} onChange={(event) => saveProxyPreference({ defaultProxyProvider: event.target.value })}>{proxyProviderOptions.map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></div>
        <div className="setting-row"><div><strong>保存请求摘要</strong><span>默认关闭；当前版本仍不会保存完整 prompt</span></div><label className="check-field"><input type="checkbox" checked={appInfo.preferences.saveRequestSummary === true} onChange={(event) => saveProxyPreference({ saveRequestSummary: event.target.checked })} /><span>{appInfo.preferences.saveRequestSummary ? '已开启' : '已关闭'}</span></label></div>
      </section>
      <section className="security-panel panel">
        <div className="security-mark" aria-hidden="true">✓</div>
        <div><p className="eyebrow">安全说明</p><h2>密钥留在你的电脑</h2><ul><li>API Key 只保存在本机，并使用 Electron safeStorage 加密。</li><li>TokenHub 不会把 API Key 上传到服务器。</li><li>TokenHub 不会把完整 API Key 写入控制台或日志。</li></ul></div>
      </section>
      <section className="security-panel panel openai-help-panel">
        <div className="security-mark" aria-hidden="true">API</div>
        <div>
          <p className="eyebrow">官方接口查询说明</p>
          <h2>阶段 5 支持官方查询与本地代理</h2>
          <ul>
            <li>OpenAI 使用官方组织用量和费用接口，通常需要 OpenAI Admin API Key。</li>
            <li>OpenRouter 使用官方 credits 和 current key 接口读取额度与 Key 使用情况。</li>
            <li>DeepSeek 使用官方 balance 接口读取账户余额。</li>
            <li>普通项目 API Key 可能无法查询组织用量。</li>
            <li>API Key 只保存在本机，不上传服务器。</li>
          </ul>
        </div>
      </section>
      <section className="security-panel panel">
        <div className="security-mark" aria-hidden="true">⇄</div>
        <div><p className="eyebrow">本地代理安全说明</p><h2>默认不保存完整 prompt</h2><ul><li>TokenHub 默认只记录 token、模型、平台、费用和时间。</li><li>API Key 只保存在本机，不上传服务器。</li><li>本地代理只监听 127.0.0.1，默认地址为 http://127.0.0.1:8787/v1。</li><li>本地代理统计数据会实时写入，不依赖自动刷新。</li></ul></div>
      </section>
    </div>
  );
}
