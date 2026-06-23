import { useCallback, useEffect, useState } from 'react';
import ErrorMessage from '../components/ErrorMessage.jsx';
import StatusBadge from '../components/StatusBadge.jsx';

const EMPTY_RULE = {
  id: null,
  provider_account_id: '',
  period: 'monthly',
  limit_amount: '',
  currency: 'CNY',
  warning_percent: 80,
  is_enabled: true,
};

function formatAmount(amount, currency = 'USD') {
  const value = Number(amount) || 0;
  if (currency === 'CNY') return `¥${value.toFixed(2)}`;
  return `$${value.toFixed(2)}`;
}

function formatTime(value) {
  if (!value) return '—';
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? value : date.toLocaleString('zh-CN', { hour12: false });
}

function statusTone(level) {
  if (level === 'danger') return 'muted';
  if (level === 'warning') return 'info';
  if (level === 'normal') return 'success';
  return 'muted';
}

export default function Budget() {
  const [rules, setRules] = useState([]);
  const [providers, setProviders] = useState([]);
  const [form, setForm] = useState(EMPTY_RULE);
  const [formOpen, setFormOpen] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [saving, setSaving] = useState(false);
  const [summary, setSummary] = useState({ rules: [], recent_alerts: [], has_rules: false });

  const loadData = useCallback(async () => {
    if (!window.tokenhub) {
      setError('请通过 Electron 桌面窗口打开 TokenHub。');
      return;
    }
    try {
      const [budgetRules, providerAccounts, budgetSummary] = await Promise.all([
        window.tokenhub.budgets.list(),
        window.tokenhub.providers.list(),
        window.tokenhub.budget.getSummary(),
      ]);
      setRules(budgetRules);
      setProviders(providerAccounts);
      setSummary(budgetSummary);
      setError('');
    } catch (requestError) {
      setError(requestError.message);
    }
  }, []);

  useEffect(() => { loadData(); }, [loadData]);

  function openCreate() {
    setForm(EMPTY_RULE);
    setFormOpen(true);
  }

  function openEdit(rule) {
    setForm({
      id: rule.id,
      provider_account_id: rule.provider_account_id ?? '',
      period: rule.period,
      limit_amount: rule.limit_amount,
      currency: rule.currency,
      warning_percent: rule.warning_percent,
      is_enabled: rule.is_enabled,
    });
    setFormOpen(true);
  }

  function updateField(event) {
    const { name, value, type, checked } = event.target;
    setForm((current) => ({ ...current, [name]: type === 'checkbox' ? checked : value }));
  }

  async function saveRule(event) {
    event.preventDefault();
    setSaving(true);
    setError('');
    const provider = providers.find((item) => item.id === Number(form.provider_account_id));
    const scopeName = provider?.display_name ?? '全局';
    const periodName = form.period === 'daily' ? '每日' : '每月';
    try {
      await window.tokenhub.budgets.save({ ...form, name: `${scopeName}${periodName}预算` });
      setNotice('预算规则已保存。');
      setFormOpen(false);
      await loadData();
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setSaving(false);
    }
  }

  async function toggleRule(rule) {
    try {
      await window.tokenhub.budgets.save({ ...rule, is_enabled: !rule.is_enabled });
      await loadData();
    } catch (requestError) {
      setError(requestError.message);
    }
  }

  async function checkNow() {
    try {
      const result = await window.tokenhub.budget.checkNow();
      setNotice(result.triggered.length ? `预算检查完成，新增 ${result.triggered.length} 条提醒。` : '预算检查完成，没有新增提醒。');
      await loadData();
    } catch (requestError) {
      setError(requestError.message);
    }
  }

  async function markRead(alert) {
    try {
      await window.tokenhub.alerts.markRead(alert.id);
      await loadData();
    } catch (requestError) {
      setError(requestError.message);
    }
  }

  const summaryByRuleId = new Map((summary.rules || []).map((item) => [item.rule_id, item]));

  return (
    <div className="page">
      <header className="page-header"><div><p className="eyebrow">风险控制</p><h1>预算提醒</h1><p>设置全局或单个平台的每日、每月支出边界。</p></div><div className="header-actions"><button className="secondary-button" type="button" onClick={checkNow}>立即检查预算</button><button className="primary-button" type="button" onClick={openCreate}>新建规则</button></div></header>
      {error && <ErrorMessage title="预算操作失败" message={error} />}
      {notice && <div className="success-message" role="status">{notice}</div>}

      {formOpen && <section className="panel form-panel">
        <div className="form-panel-heading"><div><p className="eyebrow">预算刻度</p><h2>{form.id ? '编辑预算规则' : '新建预算规则'}</h2></div><button className="icon-button" type="button" aria-label="关闭" onClick={() => setFormOpen(false)}>×</button></div>
        <form className="form-grid budget-form" onSubmit={saveRule}>
          <label><span>适用范围</span><select name="provider_account_id" value={form.provider_account_id} onChange={updateField}><option value="">全局预算</option>{providers.map((provider) => <option key={provider.id} value={provider.id}>{provider.display_name}</option>)}</select></label>
          <label><span>预算周期</span><select name="period" value={form.period} onChange={updateField}><option value="daily">每日</option><option value="monthly">每月</option></select></label>
          <label><span>预算金额</span><input name="limit_amount" type="number" min="0.01" step="0.01" value={form.limit_amount} onChange={updateField} required /></label>
          <label><span>币种</span><select name="currency" value={form.currency} onChange={updateField}><option value="CNY">CNY · 人民币</option><option value="USD">USD · 美元</option></select></label>
          <label><span>提醒阈值（%）</span><input name="warning_percent" type="number" min="1" max="100" step="1" value={form.warning_percent} onChange={updateField} required /></label>
          <label className="check-field"><input name="is_enabled" type="checkbox" checked={form.is_enabled} onChange={updateField} /><span>启用这条规则</span></label>
          <div className="form-actions form-span-2"><button className="secondary-button" type="button" onClick={() => setFormOpen(false)}>取消</button><button className="primary-button" type="submit" disabled={saving}>{saving ? '保存中…' : '保存预算'}</button></div>
        </form>
      </section>}

      <section className="rule-grid">
        {!rules.length && <div className="panel empty-state rule-empty"><span className="empty-icon">◔</span><h2>尚未设置预算</h2><p>尚未设置预算。设置预算后，TokenHub 会在花费接近或超过预算时提醒你。</p></div>}
        {rules.map((rule) => {
          const item = summaryByRuleId.get(rule.id);
          const percent = Number(item?.percent || 0);
          return <article className="panel rule-card" key={rule.id}>
          <div className="rule-card-top"><span className="rule-scope">{rule.provider_name || '全局'}</span><StatusBadge label={item?.status || (rule.is_enabled ? '正常' : '已停用')} status={statusTone(item?.level)} /></div>
          <h2>{rule.period === 'daily' ? '每日预算' : '每月预算'}</h2>
          <strong className="rule-amount">{rule.currency} {Number(rule.limit_amount).toFixed(2)}</strong>
          <p>已用 {formatAmount(item?.spent || 0, rule.currency)} / {formatAmount(rule.limit_amount, rule.currency)} · {percent.toFixed(1)}%</p>
          <div className="budget-progress"><span style={{ width: `${Math.min(percent, 100)}%` }} /></div>
          <div className="rule-actions"><button type="button" onClick={() => openEdit(rule)}>编辑</button><button type="button" onClick={() => toggleRule(rule)}>{rule.is_enabled ? '禁用' : '启用'}</button></div>
        </article>;
        })}
      </section>
      <section className="panel alerts-panel">
        <div className="panel-heading"><div><p className="eyebrow">提醒中心</p><h2>最近 10 条预算提醒</h2></div></div>
        {!summary.recent_alerts?.length && <div className="table-empty"><strong>暂无预算提醒</strong><p>达到预算 80% 或 100% 后，这里会记录提醒。</p></div>}
        {summary.recent_alerts?.map((alert) => (
          <div className="alert-row" key={alert.id}>
            <div><strong>{alert.title}</strong><span>{alert.message}</span><small>{formatTime(alert.triggered_at)} · {alert.provider_name || '全局'}</small></div>
            <div className="alert-actions"><StatusBadge label={alert.is_read ? '已读' : '未读'} status={alert.is_read ? 'muted' : statusTone(alert.level)} />{!alert.is_read && <button className="text-action" type="button" onClick={() => markRead(alert)}>标记已读</button>}</div>
          </div>
        ))}
      </section>
    </div>
  );
}
