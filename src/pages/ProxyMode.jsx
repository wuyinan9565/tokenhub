import { useCallback, useEffect, useState } from 'react';
import ErrorMessage from '../components/ErrorMessage.jsx';
import StatusBadge from '../components/StatusBadge.jsx';

const providerOptions = [
  ['openai', 'OpenAI'],
  ['openrouter', 'OpenRouter'],
  ['deepseek', 'DeepSeek'],
  ['openai-compatible', 'OpenAI-Compatible'],
  ['qwen', '通义千问'],
  ['doubao', '豆包'],
];

const EMPTY_STATS = {
  request_count: 0,
  input_tokens: 0,
  output_tokens: 0,
  cost_usd: null,
};

function formatNumber(value) {
  return Number(value || 0).toLocaleString('zh-CN');
}

function formatCost(value) {
  if (value === null || value === undefined) return '暂无估算费用';
  const number = Number(value);
  return Number.isFinite(number) ? `$${number.toFixed(4)}` : '暂无估算费用';
}

function formatTime(value) {
  if (!value) return '—';
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? value : date.toLocaleString('zh-CN', { hour12: false });
}

function formatLogCost(record) {
  if (!record.raw_usage_json) return formatCost(record.cost_usd);
  try {
    const raw = JSON.parse(record.raw_usage_json);
    if (raw.usage_missing) return '暂无 token 数据';
    if (raw.price_unknown) return '价格未知';
  } catch {
    // ignore malformed old records
  }
  return formatCost(record.cost_usd);
}

export default function ProxyMode() {
  const [status, setStatus] = useState({ running: false, baseUrl: 'http://127.0.0.1:8787/v1', port: 8787, defaultProxyProvider: 'openai' });
  const [form, setForm] = useState({ proxyPort: 8787, defaultProxyProvider: 'openai' });
  const [stats, setStats] = useState(EMPTY_STATS);
  const [logs, setLogs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const loadProxyData = useCallback(async () => {
    if (!window.tokenhub?.proxy) {
      setError('请通过 Electron 桌面窗口打开 TokenHub。');
      setLoading(false);
      return;
    }
    try {
      const [nextStatus, config, todayStats, recentLogs] = await Promise.all([
        window.tokenhub.proxy.status(),
        window.tokenhub.proxy.getConfig(),
        window.tokenhub.proxy.getTodayStats(),
        window.tokenhub.proxy.getRecentLogs(),
      ]);
      setStatus(nextStatus);
      setForm({
        proxyPort: config.proxyPort,
        defaultProxyProvider: config.defaultProxyProvider,
      });
      setStats(todayStats || EMPTY_STATS);
      setLogs(recentLogs || []);
      setError('');
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { loadProxyData(); }, [loadProxyData]);

  async function startProxy() {
    setBusy(true);
    setError('');
    setNotice('');
    try {
      await window.tokenhub.proxy.start();
      setNotice('本地代理已启动。');
      await loadProxyData();
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setBusy(false);
    }
  }

  async function stopProxy() {
    setBusy(true);
    setError('');
    setNotice('');
    try {
      await window.tokenhub.proxy.stop();
      setNotice('本地代理已停止。');
      await loadProxyData();
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setBusy(false);
    }
  }

  async function saveProxyConfig() {
    setBusy(true);
    setError('');
    setNotice('');
    try {
      await window.tokenhub.proxy.setConfig({
        proxyPort: Number(form.proxyPort),
        defaultProxyProvider: form.defaultProxyProvider,
      });
      setNotice('本地代理配置已保存。');
      await loadProxyData();
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setBusy(false);
    }
  }

  async function copyProxyAddress() {
    try {
      await navigator.clipboard.writeText(status.baseUrl || 'http://127.0.0.1:8787/v1');
      setNotice('代理地址已复制。');
    } catch {
      setError('复制失败，请手动复制代理地址。');
    }
  }

  async function writeMockLog() {
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const result = await window.tokenhub.proxy.mockChatCompletion();
      setNotice(result.message || '仅开发测试数据已写入。');
      await loadProxyData();
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="page">
      <header className="page-header">
        <div><p className="eyebrow">采集</p><h1>本地代理</h1><p>把项目 base_url 改成 TokenHub 本地代理地址后，自动统计 token 和估算费用。</p></div>
        <StatusBadge label={status.running ? '运行中' : '未运行'} status={status.running ? 'success' : 'muted'} />
      </header>

      {error && <ErrorMessage title="本地代理操作失败" message={error} />}
      {notice && <div className="success-message" role="status">{notice}</div>}

      <section className="proxy-layout">
        <article className="panel proxy-control-panel">
          <div className="panel-heading">
            <div><p className="eyebrow">代理状态</p><h2>本地代理状态：{status.running ? '运行中' : '未运行'}</h2></div>
          </div>
          <div className="proxy-address-box">
            <span>代理地址</span>
            <code>{status.baseUrl || 'http://127.0.0.1:8787/v1'}</code>
          </div>
          <div className="form-grid proxy-config-grid">
            <label><span>代理端口</span><input type="number" min="1024" max="65535" value={form.proxyPort} onChange={(event) => setForm((current) => ({ ...current, proxyPort: event.target.value }))} /></label>
            <label><span>默认代理平台</span><select value={form.defaultProxyProvider} onChange={(event) => setForm((current) => ({ ...current, defaultProxyProvider: event.target.value }))}>{providerOptions.map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label>
          </div>
          <div className="proxy-actions">
            <button className="primary-button" type="button" onClick={startProxy} disabled={busy || status.running}>{busy ? '处理中…' : '启动代理'}</button>
            <button className="secondary-button" type="button" onClick={stopProxy} disabled={busy || !status.running}>停止代理</button>
            <button className="secondary-button" type="button" onClick={copyProxyAddress}>复制代理地址</button>
            <button className="secondary-button" type="button" onClick={saveProxyConfig} disabled={busy}>保存默认代理平台</button>
            <button className="text-action" type="button" onClick={writeMockLog} disabled={busy}>写入 Mock 请求</button>
          </div>
        </article>

        <aside className="panel proxy-stats-panel">
          <p className="eyebrow">今日统计</p>
          <div className="proxy-stat-list">
            <div><span>今日代理请求数</span><strong>{formatNumber(stats.request_count)}</strong></div>
            <div><span>今日代理 input tokens</span><strong>{formatNumber(stats.input_tokens)}</strong></div>
            <div><span>今日代理 output tokens</span><strong>{formatNumber(stats.output_tokens)}</strong></div>
            <div><span>今日代理估算费用</span><strong>{formatCost(stats.cost_usd)}</strong></div>
          </div>
        </aside>
      </section>

      <section className="panel proxy-doc-panel">
        <div><p className="eyebrow">使用方法</p><h2>把你原项目里的 base_url 改成：</h2></div>
        <code className="proxy-big-url">{status.baseUrl || 'http://127.0.0.1:8787/v1'}</code>
        <div className="proxy-example-grid">
          <div><span>原来</span><code>https://api.openai.com/v1</code></div>
          <div><span>改成</span><code>{status.baseUrl || 'http://127.0.0.1:8787/v1'}</code></div>
        </div>
        <p>第一版支持：<code>POST /v1/chat/completions</code>。默认不保存完整 prompt，只记录 token、模型、平台、费用和时间。</p>
      </section>

      <section className="panel table-panel">
        <div className="table-toolbar">
          <span className="record-count">{loading ? '读取中…' : `最近 ${logs.length} 条代理请求`}</span>
        </div>
        <div className="proxy-log-head"><span>时间</span><span>平台</span><span>模型</span><span>输入</span><span>输出</span><span>费用</span></div>
        {!loading && !logs.length && <div className="table-empty"><strong>暂无代理请求</strong><p>启动本地代理并完成请求后，这里会显示最近 10 条记录。</p></div>}
        {logs.map((record) => (
          <div className="proxy-log-row" key={record.id}>
            <span>{formatTime(record.occurred_at)}</span>
            <strong>{record.provider_name || record.provider_type || '本地代理'}</strong>
            <code>{record.model}</code>
            <span>{formatNumber(record.input_tokens)}</span>
            <span>{formatNumber(record.output_tokens)}</span>
            <span>{formatLogCost(record)}</span>
          </div>
        ))}
      </section>
    </div>
  );
}
