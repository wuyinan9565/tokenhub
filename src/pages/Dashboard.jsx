import { useCallback, useEffect, useMemo, useState } from 'react';
import StatCard from '../components/StatCard.jsx';
import StatusBadge from '../components/StatusBadge.jsx';
import ErrorMessage from '../components/ErrorMessage.jsx';

function formatNumber(value) {
  return Number(value || 0).toLocaleString('zh-CN');
}

function formatUsd(value, hasData = true, emptyLabel = '暂无数据') {
  if (value === null || value === undefined || value === '') return emptyLabel;
  const number = Number(value);
  if (!hasData || !Number.isFinite(number)) return emptyLabel;
  return `$${number.toFixed(2)}`;
}

function formatBalance(value, currency = 'CNY', hasData = true) {
  if (value === null || value === undefined || value === '') return '暂无余额数据';
  const number = Number(value);
  if (!hasData || !Number.isFinite(number)) return '暂无余额数据';
  if (currency === 'CNY') return `¥${number.toFixed(2)}`;
  if (currency === 'USD') return `$${number.toFixed(2)}`;
  return `${currency} ${number.toFixed(2)}`;
}

function formatCurrency(value, currency = 'USD') {
  const number = Number(value || 0);
  if (currency === 'CNY') return `¥${number.toFixed(2)}`;
  if (currency === 'USD') return `$${number.toFixed(2)}`;
  return `${currency} ${number.toFixed(2)}`;
}

function formatTime(value) {
  if (!value) return '尚未刷新';
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? value : date.toLocaleString('zh-CN', { hour12: false });
}

function formatClock(value) {
  if (!value) return '—';
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? value : date.toLocaleTimeString('zh-CN', { hour12: false, hour: '2-digit', minute: '2-digit' });
}

function statusMeta(status) {
  if (status === 'normal') return ['正常', 'success'];
  if (status === 'error') return ['异常', 'muted'];
  return ['未知', 'info'];
}

function budgetStatusTone(status) {
  if (status === '正常') return 'success';
  if (status === '接近预算') return 'warning';
  if (status === '已超预算') return 'danger';
  return 'muted';
}

const EMPTY_OPENAI_STATS = {
  today: { request_count: 0, input_tokens: 0, output_tokens: 0, cached_tokens: 0, cost_usd: 0 },
  month: { cost_usd: 0 },
};

const EMPTY_OPENROUTER_STATS = {
  credits: { total_credits: 0, total_usage: 0, remaining_credits: 0, has_data: false },
  key: {
    usage_daily: null,
    usage_weekly: null,
    usage_monthly: null,
    limit: null,
    limit_remaining: null,
    has_data: false,
  },
};

const EMPTY_DEEPSEEK_STATS = {
  is_available: null,
  primary_balance: null,
};

const EMPTY_PROXY_STATS = {
  request_count: 0,
  input_tokens: 0,
  output_tokens: 0,
  cost_usd: null,
};

const proxyProviderLabels = {
  openai: 'OpenAI',
  openrouter: 'OpenRouter',
  deepseek: 'DeepSeek',
  'openai-compatible': 'OpenAI-Compatible',
  qwen: '通义千问',
  doubao: '豆包',
};

function providerAccounts(accounts, providerType) {
  return accounts.filter((account) => account.provider_type === providerType);
}

export default function Dashboard() {
  const [accounts, setAccounts] = useState([]);
  const [statsById, setStatsById] = useState({});
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [proxyStatus, setProxyStatus] = useState({ running: false, baseUrl: 'http://127.0.0.1:8787/v1', defaultProxyProvider: 'openai' });
  const [proxyStats, setProxyStats] = useState(EMPTY_PROXY_STATS);
  const [budgetSummary, setBudgetSummary] = useState(null);
  const [schedulerStatus, setSchedulerStatus] = useState(null);

  const openAIAccounts = useMemo(() => providerAccounts(accounts, 'openai'), [accounts]);
  const openRouterAccounts = useMemo(() => providerAccounts(accounts, 'openrouter'), [accounts]);
  const deepSeekAccounts = useMemo(() => providerAccounts(accounts, 'deepseek'), [accounts]);
  const supportedAccounts = useMemo(
    () => accounts.filter((account) => ['openai', 'openrouter', 'deepseek'].includes(account.provider_type)),
    [accounts],
  );

  const loadAccounts = useCallback(async () => {
    if (!window.tokenhub) {
      setError('请通过 Electron 桌面窗口打开 TokenHub。');
      setLoading(false);
      return;
    }
    try {
      setAccounts(await window.tokenhub.providers.list());
      setError('');
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setLoading(false);
    }
  }, []);

  const loadProxy = useCallback(async () => {
    if (!window.tokenhub?.proxy) return;
    try {
      const [status, stats] = await Promise.all([
        window.tokenhub.proxy.status(),
        window.tokenhub.proxy.getTodayStats(),
      ]);
      setProxyStatus(status);
      setProxyStats(stats || EMPTY_PROXY_STATS);
    } catch {
      setProxyStatus((current) => ({ ...current, running: false }));
    }
  }, []);

  const loadSystemStatus = useCallback(async () => {
    if (!window.tokenhub) return;
    try {
      const [summary, scheduler] = await Promise.all([
        window.tokenhub.budget?.getSummary?.(),
        window.tokenhub.scheduler?.getStatus?.(),
      ]);
      if (summary) setBudgetSummary(summary);
      if (scheduler) setSchedulerStatus(scheduler);
    } catch {
      // Dashboard 状态卡片读取失败不阻断主页面。
    }
  }, []);

  useEffect(() => {
    loadAccounts();
    loadProxy();
    loadSystemStatus();
  }, [loadAccounts, loadProxy, loadSystemStatus]);

  function mergeRefreshResults(results) {
    const successItems = results.filter((item) => item.ok);
    if (!successItems.length) return;
    setStatsById((current) => {
      const next = { ...current };
      for (const item of successItems) next[item.provider_account_id] = item.data;
      return next;
    });
  }

  async function refreshAllPlatforms() {
    setRefreshing(true);
    setError('');
    setNotice('');
    try {
      const refreshResult = window.tokenhub.scheduler?.refreshNow
        ? await window.tokenhub.scheduler.refreshNow()
        : await window.tokenhub.platforms.refreshAll();
      if (refreshResult?.ok === false) throw new Error(refreshResult.error || '刷新全部平台失败。');
      const results = Array.isArray(refreshResult) ? refreshResult : (refreshResult.results || []);
      const failedItems = results.filter((item) => !item.ok);
      mergeRefreshResults(results);
      if (!results.length) setNotice('尚未找到已启用的 OpenAI、OpenRouter 或 DeepSeek 平台。');
      else setNotice('已刷新全部已启用平台，并已检查预算风险。');
      if (failedItems.length) setError(failedItems.map((item) => item.error).join('；'));
      await loadAccounts();
      await loadProxy();
      await loadSystemStatus();
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setRefreshing(false);
    }
  }

  async function mockRefresh(account) {
    const mockActions = {
      openai: window.tokenhub?.openai?.mockRefresh,
      openrouter: window.tokenhub?.openrouter?.mockRefresh,
      deepseek: window.tokenhub?.deepseek?.mockRefresh,
    };
    const action = mockActions[account.provider_type];
    if (!action) return;

    setRefreshing(true);
    setError('');
    setNotice('');
    try {
      const data = await action(account.id);
      setStatsById((current) => ({ ...current, [account.id]: data }));
      setNotice('仅开发测试数据：Mock 刷新结果已写入用量日志。');
      await loadAccounts();
      await loadProxy();
      await loadSystemStatus();
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setRefreshing(false);
    }
  }

  const totalOpenAITodayCost = openAIAccounts.reduce((sum, account) => sum + Number(statsById[account.id]?.today?.cost_usd || 0), 0);
  const totalOpenAITodayTokens = openAIAccounts.reduce((sum, account) => (
    sum + Number(statsById[account.id]?.today?.input_tokens || 0) + Number(statsById[account.id]?.today?.output_tokens || 0)
  ), 0);
  const totalOpenRouterRemaining = openRouterAccounts.reduce((sum, account) => sum + Number(statsById[account.id]?.credits?.remaining_credits || 0), 0);
  const totalDeepSeekBalance = deepSeekAccounts.reduce((sum, account) => sum + Number(statsById[account.id]?.primary_balance?.total_balance || 0), 0);
  const hasOpenAIStats = openAIAccounts.some((account) => statsById[account.id]?.today);
  const hasOpenRouterStats = openRouterAccounts.some((account) => statsById[account.id]?.credits?.has_data);
  const hasDeepSeekStats = deepSeekAccounts.some((account) => statsById[account.id]?.primary_balance);
  const globalDailyBudget = budgetSummary?.global_daily;
  const globalMonthlyBudget = budgetSummary?.global_monthly;
  const budgetStatus = budgetSummary?.status || '未设置';
  const autoRefreshLabel = schedulerStatus?.refreshInterval === 'manual'
    ? '自动刷新：已关闭'
    : `自动刷新：${schedulerStatus?.label || '读取中'}`;
  const autoRefreshDetail = schedulerStatus?.refreshInterval === 'manual'
    ? '可在设置页开启'
    : `下次刷新：${formatClock(schedulerStatus?.nextRefreshAt)}`;

  return (
    <div className="page">
      <header className="page-header">
        <div><p className="eyebrow">总览</p><h1>官方余额与用量监控</h1><p>当前支持 OpenAI、OpenRouter 与 DeepSeek 的官方查询。</p></div>
        <div className="header-actions">
          <StatusBadge label="阶段 6 · 自动刷新与预算提醒" status="info" />
          <StatusBadge label={autoRefreshLabel} status={schedulerStatus?.refreshInterval === 'manual' ? 'muted' : 'success'} />
          <button className="primary-button" type="button" onClick={refreshAllPlatforms} disabled={refreshing || loading}>
            {refreshing ? '刷新中…' : '刷新全部平台'}
          </button>
        </div>
      </header>

      {error && <ErrorMessage title="平台刷新失败" message={error} />}
      {notice && <div className="success-message" role="status">{notice}</div>}

      <section className="stat-grid" aria-label="多平台概览">
        <StatCard label="OpenAI 今日费用" value={formatUsd(totalOpenAITodayCost, hasOpenAIStats, '暂无费用数据')} detail={`${formatNumber(totalOpenAITodayTokens)} tokens`} tone="blue" />
        <StatCard label="OpenRouter 剩余额度" value={formatUsd(totalOpenRouterRemaining, hasOpenRouterStats, '暂无额度数据')} detail="官方 credits 接口" tone="cyan" />
        <StatCard label="DeepSeek 总余额" value={formatBalance(totalDeepSeekBalance, 'CNY', hasDeepSeekStats)} detail="优先展示 CNY" tone="violet" />
        <StatCard label="本地代理请求" value={`${formatNumber(proxyStats.request_count)} 次`} detail={proxyStatus.running ? '代理运行中' : '代理未启动'} tone="green" />
        <StatCard label="自动刷新状态" value={schedulerStatus?.label || '读取中'} detail={autoRefreshDetail} tone="blue" />
      </section>

      <section className="openai-section">
        {loading && <div className="panel loading-state">正在读取本地配置…</div>}
        {!loading && !supportedAccounts.length && (
          <div className="panel empty-state">
            <span className="empty-icon">◇</span>
            <h2>尚未添加官方监控平台</h2>
            <p>请先到“平台管理”中添加 OpenAI、OpenRouter 或 DeepSeek API Key。</p>
          </div>
        )}

        <article className="panel openai-card">
          <div className="openai-card-head">
            <div>
              <p className="eyebrow">本地代理</p>
              <h2>{proxyStatus.running ? '本地代理运行中' : '本地代理未启动'}</h2>
              <span>{proxyStatus.baseUrl || 'http://127.0.0.1:8787/v1'}</span>
            </div>
            <div className="openai-card-status">
              <StatusBadge label={proxyStatus.running ? '运行中' : '未运行'} status={proxyStatus.running ? 'success' : 'muted'} />
              <small>默认平台：{proxyProviderLabels[proxyStatus.defaultProxyProvider] || proxyStatus.defaultProxyProvider || '未选择'}</small>
            </div>
          </div>
          {!proxyStatus.running && <p className="inline-warning">本地代理未启动。启动后，你可以把项目的 base_url 改成 TokenHub 代理地址来统计费用。</p>}
          <div className="openai-metrics">
            <div><span>今日代理请求</span><strong>{formatNumber(proxyStats.request_count)} 次</strong></div>
            <div><span>今日输入 Tokens</span><strong>{formatNumber(proxyStats.input_tokens)}</strong></div>
            <div><span>今日输出 Tokens</span><strong>{formatNumber(proxyStats.output_tokens)}</strong></div>
            <div><span>今日估算费用</span><strong>{formatUsd(proxyStats.cost_usd, proxyStats.cost_usd !== null, '暂无估算费用')}</strong></div>
          </div>
        </article>

        {openAIAccounts.map((account) => {
          const stats = statsById[account.id] || EMPTY_OPENAI_STATS;
          const hasAccountStats = Boolean(statsById[account.id]);
          const [statusLabel, statusTone] = statusMeta(account.last_status);
          return (
            <article className="panel openai-card" key={account.id}>
              <div className="openai-card-head">
                <div><p className="eyebrow">OpenAI</p><h2>{account.display_name}</h2><span>{account.masked_api_key || '未设置 API Key'}</span></div>
                <div className="openai-card-status"><StatusBadge label={stats.is_mock ? '仅开发测试数据' : statusLabel} status={stats.is_mock ? 'info' : statusTone} /><small>最近刷新：{formatTime(account.last_refresh_at)}</small></div>
              </div>
              {account.last_error && <p className="inline-warning">{account.last_error}</p>}
              <div className="openai-metrics">
                <div><span>今日费用</span><strong>{formatUsd(stats.today.cost_usd, hasAccountStats, '暂无费用数据')}</strong></div>
                <div><span>本月费用</span><strong>{formatUsd(stats.month.cost_usd, hasAccountStats, '暂无费用数据')}</strong></div>
                <div><span>今日请求数</span><strong>{formatNumber(stats.today.request_count)}</strong></div>
                <div><span>今日输入 tokens</span><strong>{formatNumber(stats.today.input_tokens)}</strong></div>
                <div><span>今日输出 tokens</span><strong>{formatNumber(stats.today.output_tokens)}</strong></div>
                <div><span>今日缓存 tokens</span><strong>{formatNumber(stats.today.cached_tokens)}</strong></div>
              </div>
              <div className="openai-actions"><button className="text-action" type="button" onClick={() => mockRefresh(account)} disabled={refreshing}>开发 Mock 刷新</button></div>
            </article>
          );
        })}

        {openRouterAccounts.map((account) => {
          const stats = statsById[account.id] || EMPTY_OPENROUTER_STATS;
          const [statusLabel, statusTone] = statusMeta(account.last_status);
          const creditsHasData = Boolean(stats.credits?.has_data);
          const keyHasData = Boolean(stats.key?.has_data);
          return (
            <article className="panel openai-card" key={account.id}>
              <div className="openai-card-head">
                <div><p className="eyebrow">OpenRouter</p><h2>{account.display_name}</h2><span>{account.masked_api_key || '未设置 API Key'}</span></div>
                <div className="openai-card-status"><StatusBadge label={stats.is_mock ? '仅开发测试数据' : statusLabel} status={stats.is_mock ? 'info' : statusTone} /><small>最近刷新：{formatTime(account.last_refresh_at)}</small></div>
              </div>
              {account.last_error && <p className="inline-warning">{account.last_error}</p>}
              <div className="openai-metrics">
                <div><span>总额度</span><strong>{formatUsd(stats.credits.total_credits, creditsHasData, '暂无额度数据')}</strong></div>
                <div><span>已使用</span><strong>{formatUsd(stats.credits.total_usage, creditsHasData, '暂无额度数据')}</strong></div>
                <div><span>剩余额度</span><strong>{formatUsd(stats.credits.remaining_credits, creditsHasData, '暂无额度数据')}</strong></div>
                <div><span>今日使用</span><strong>{formatUsd(stats.key.usage_daily, keyHasData)}</strong></div>
                <div><span>本周使用</span><strong>{formatUsd(stats.key.usage_weekly, keyHasData)}</strong></div>
                <div><span>本月使用</span><strong>{formatUsd(stats.key.usage_monthly, keyHasData)}</strong></div>
                <div><span>Key 限额</span><strong>{formatUsd(stats.key.limit, keyHasData)}</strong></div>
                <div><span>Key 剩余</span><strong>{formatUsd(stats.key.limit_remaining, keyHasData)}</strong></div>
                <div><span>状态</span><strong>{statusLabel}</strong></div>
              </div>
              <div className="openai-actions"><button className="text-action" type="button" onClick={() => mockRefresh(account)} disabled={refreshing}>开发 Mock 刷新</button></div>
            </article>
          );
        })}

        {deepSeekAccounts.map((account) => {
          const stats = statsById[account.id] || EMPTY_DEEPSEEK_STATS;
          const [statusLabel, statusTone] = statusMeta(account.last_status);
          const primary = stats.primary_balance;
          const hasBalance = Boolean(primary);
          const currency = primary?.currency ?? 'CNY';
          return (
            <article className="panel openai-card" key={account.id}>
              <div className="openai-card-head">
                <div><p className="eyebrow">DeepSeek</p><h2>{account.display_name}</h2><span>{account.masked_api_key || '未设置 API Key'}</span></div>
                <div className="openai-card-status"><StatusBadge label={stats.is_mock ? '仅开发测试数据' : statusLabel} status={stats.is_mock ? 'info' : statusTone} /><small>最近刷新：{formatTime(account.last_refresh_at)}</small></div>
              </div>
              {account.last_error && <p className="inline-warning">{account.last_error}</p>}
              <div className="openai-metrics">
                <div><span>账户状态</span><strong>{stats.is_available === null ? '未刷新' : stats.is_available === false ? '不可用' : '可用'}</strong></div>
                <div><span>总余额</span><strong>{formatBalance(primary?.total_balance, currency, hasBalance)}</strong></div>
                <div><span>赠送余额</span><strong>{formatBalance(primary?.granted_balance, currency, hasBalance)}</strong></div>
                <div><span>充值余额</span><strong>{formatBalance(primary?.topped_up_balance, currency, hasBalance)}</strong></div>
                <div><span>状态</span><strong>{statusLabel}</strong></div>
              </div>
              <div className="openai-actions"><button className="text-action" type="button" onClick={() => mockRefresh(account)} disabled={refreshing}>开发 Mock 刷新</button></div>
            </article>
          );
        })}
      </section>

      <section className="dashboard-grid">
        <article className="panel usage-panel">
          <div className="panel-heading"><div><p className="eyebrow">用量日志</p><h2>官方查询结果写入本机 SQLite</h2></div><span className="unit-label">官方接口</span></div>
          <div className="empty-chart">
            <div className="chart-lines" aria-hidden="true"><i /><i /><i /><i /></div>
            <div className="empty-copy"><strong>阶段 5 已支持本地代理</strong><span>当前第一版支持 OpenAI-compatible chat completions 请求统计。</span></div>
          </div>
        </article>

        <aside className="panel budget-panel">
          <div className="panel-heading">
            <div><p className="eyebrow">预算概览</p><h2>全局预算状态</h2></div>
            <StatusBadge label={budgetStatus} status={budgetStatusTone(budgetStatus)} />
          </div>
          {budgetSummary?.has_rules ? (
            <div className="dashboard-budget-list">
              <div>
                <span>今日花费</span>
                <strong>
                  {globalDailyBudget
                    ? `${formatCurrency(globalDailyBudget.spent, globalDailyBudget.currency)} / ${formatCurrency(globalDailyBudget.limit, globalDailyBudget.currency)}`
                    : '未设置每日全局预算'}
                </strong>
                <small>{globalDailyBudget ? `${globalDailyBudget.percent.toFixed(1)}% · ${globalDailyBudget.status}` : '可在预算页添加'}</small>
              </div>
              <div>
                <span>本月花费</span>
                <strong>
                  {globalMonthlyBudget
                    ? `${formatCurrency(globalMonthlyBudget.spent, globalMonthlyBudget.currency)} / ${formatCurrency(globalMonthlyBudget.limit, globalMonthlyBudget.currency)}`
                    : '未设置每月全局预算'}
                </strong>
                <small>{globalMonthlyBudget ? `${globalMonthlyBudget.percent.toFixed(1)}% · ${globalMonthlyBudget.status}` : '可在预算页添加'}</small>
              </div>
            </div>
          ) : (
            <div className="dashboard-budget-empty">尚未设置预算提醒。</div>
          )}
          <p className="panel-note">自动刷新完成后会立即检查预算；达到阈值或超额时写入提醒中心并发送系统通知。</p>
        </aside>
      </section>
    </div>
  );
}
