import { useCallback, useEffect, useState } from 'react';
import ErrorMessage from '../components/ErrorMessage.jsx';

const sourceLabels = {
  sync: '官方查询',
  official_api: '官方接口',
  official_api_mock: '仅开发测试数据',
  local_proxy: '本地代理',
  proxy: '本地代理',
  manual: '手动记录',
};

function formatTime(value) {
  if (!value) return '—';
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? value : date.toLocaleString('zh-CN', { hour12: false });
}

function formatProvider(record) {
  if (record.provider_type === 'openai') return 'OpenAI';
  if (record.provider_type === 'openrouter') return 'OpenRouter';
  if (record.provider_type === 'deepseek') return 'DeepSeek';
  if (record.provider_type === 'openai-compatible') return 'OpenAI-Compatible';
  if (record.provider_type === 'qwen') return '通义千问';
  if (record.provider_type === 'doubao') return '豆包';
  return record.provider_name || '未关联平台';
}

function formatCost(record) {
  if (record.source === 'local_proxy') {
    try {
      const raw = JSON.parse(record.raw_usage_json || '{}');
      if (raw.usage_missing) return '暂无 token 数据';
      if (raw.price_unknown) return '价格未知';
    } catch {
      // ignore old malformed records
    }
    if (record.cost_usd === null || record.cost_usd === undefined) return '价格未知';
  }
  if (record.provider_type === 'deepseek') {
    const balance = Number(record.cost_cny ?? record.cost_amount ?? 0);
    if (!Number.isFinite(balance) || balance <= 0) return '暂无余额数据';
    if (record.currency === 'USD') return `$${balance.toFixed(2)}`;
    return `¥${balance.toFixed(2)}`;
  }
  const cost = Number(record.cost_usd ?? record.cost_amount ?? 0);
  if (!Number.isFinite(cost) || cost <= 0) return '暂无费用数据';
  return `$${cost.toFixed(2)}`;
}

export default function UsageLogs() {
  const [records, setRecords] = useState([]);
  const [providers, setProviders] = useState([]);
  const [range, setRange] = useState('month');
  const [providerId, setProviderId] = useState('');
  const [source, setSource] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadRecords = useCallback(async () => {
    if (!window.tokenhub) {
      setError('请通过 Electron 桌面窗口打开 TokenHub。');
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const [usageRecords, providerAccounts] = await Promise.all([
        window.tokenhub.usage.list({ range, provider_account_id: providerId || null, source: source || null }),
        window.tokenhub.providers.list(),
      ]);
      setRecords(usageRecords);
      setProviders(providerAccounts);
      setError('');
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setLoading(false);
    }
  }, [providerId, range, source]);

  useEffect(() => { loadRecords(); }, [loadRecords]);

  return (
    <div className="page usage-page">
      <header className="page-header"><div><p className="eyebrow">明细</p><h1>用量日志</h1><p>从本机 SQLite 读取标准化后的模型调用记录。</p></div><button className="secondary-button" type="button" disabled>导出记录</button></header>
      {error && <ErrorMessage title="读取日志失败" message={error} />}
      <section className="table-panel panel">
        <div className="table-toolbar">
          <label><span>时间范围</span><select value={range} onChange={(event) => setRange(event.target.value)}><option value="today">今日</option><option value="month">本月</option><option value="all">全部</option></select></label>
          <label><span>平台</span><select value={providerId} onChange={(event) => setProviderId(event.target.value)}><option value="">全部平台</option>{providers.map((provider) => <option key={provider.id} value={provider.id}>{provider.display_name}</option>)}</select></label>
          <label><span>来源</span><select value={source} onChange={(event) => setSource(event.target.value)}><option value="">全部</option><option value="official_api">官方接口</option><option value="local_proxy">本地代理</option></select></label>
          <span className="record-count">{loading ? '读取中…' : `${records.length} 条记录`}</span>
        </div>
        <div className="usage-table-head"><span>时间</span><span>平台</span><span>模型</span><span>来源</span><span>输入 tokens</span><span>输出 tokens</span><span>费用</span></div>
        {!loading && !records.length && <div className="table-empty"><strong>暂无用量记录</strong><p>暂无用量记录。接入官方查询或启动本地代理后，这里会显示记录。</p></div>}
        {records.map((record) => <div className="usage-table-row" key={record.id}>
          <span>{formatTime(record.occurred_at)}</span>
          <strong>{formatProvider(record)}</strong>
          <code>{record.model}</code>
          <span>{sourceLabels[record.source] || record.source}</span>
          <span>{Number(record.input_tokens).toLocaleString('zh-CN')}</span>
          <span>{Number(record.output_tokens).toLocaleString('zh-CN')}</span>
          <span>{formatCost(record)}</span>
        </div>)}
      </section>
    </div>
  );
}
