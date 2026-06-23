import { useCallback, useEffect, useState } from 'react';
import ErrorMessage from '../components/ErrorMessage.jsx';
import StatusBadge from '../components/StatusBadge.jsx';

const PROVIDER_OPTIONS = [
  ['openai', 'OpenAI'],
  ['openrouter', 'OpenRouter'],
  ['deepseek', 'DeepSeek'],
  ['openai-compatible', 'OpenAI-Compatible'],
  ['qwen', '通义千问'],
  ['doubao', '豆包'],
  ['gemini', 'Gemini'],
  ['other', '其他'],
];

const MODE_OPTIONS = [
  ['official_api', '官方接口'],
  ['local_proxy', '本地代理'],
  ['manual', '手动记录'],
];

const EMPTY_FORM = {
  provider_type: 'openai',
  display_name: 'OpenAI',
  api_key: '',
  base_url: '',
  monitor_mode: 'official_api',
  is_enabled: true,
};

const providerLabel = (type) => PROVIDER_OPTIONS.find(([value]) => value === type)?.[1] ?? type;
const modeLabel = (mode) => MODE_OPTIONS.find(([value]) => value === mode)?.[1] ?? mode;

export default function Providers() {
  const [accounts, setAccounts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [editingId, setEditingId] = useState(null);
  const [formOpen, setFormOpen] = useState(false);
  const [form, setForm] = useState(EMPTY_FORM);
  const [saving, setSaving] = useState(false);
  const [testingId, setTestingId] = useState(null);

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

  useEffect(() => { loadAccounts(); }, [loadAccounts]);

  function openCreate() {
    setEditingId(null);
    setForm(EMPTY_FORM);
    setFormOpen(true);
    setError('');
  }

  function openEdit(account) {
    setEditingId(account.id);
    setForm({
      provider_type: account.provider_type,
      display_name: account.display_name,
      api_key: '',
      base_url: account.base_url ?? '',
      monitor_mode: account.monitor_mode,
      is_enabled: account.is_enabled,
    });
    setFormOpen(true);
    setError('');
  }

  function updateField(event) {
    const { name, value, type, checked } = event.target;
    setForm((current) => ({ ...current, [name]: type === 'checkbox' ? checked : value }));
  }

  function updateProviderType(event) {
    const providerType = event.target.value;
    const currentLabel = providerLabel(form.provider_type);
    setForm((current) => ({
      ...current,
      provider_type: providerType,
      display_name: !current.display_name || current.display_name === currentLabel
        ? providerLabel(providerType)
        : current.display_name,
    }));
  }

  async function submitForm(event) {
    event.preventDefault();
    setSaving(true);
    setError('');
    try {
      if (editingId) await window.tokenhub.providers.update(editingId, form);
      else await window.tokenhub.providers.create(form);
      setNotice(editingId ? '平台配置已更新。' : '平台配置已安全保存。');
      setFormOpen(false);
      await loadAccounts();
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setSaving(false);
    }
  }

  async function toggleAccount(account) {
    try {
      await window.tokenhub.providers.update(account.id, {
        ...account,
        api_key: '',
        is_enabled: !account.is_enabled,
      });
      await loadAccounts();
    } catch (requestError) {
      setError(requestError.message);
    }
  }

  async function removeAccount(account) {
    if (!window.confirm(`确定删除“${account.display_name}”吗？相关预算规则也会被删除。`)) return;
    try {
      await window.tokenhub.providers.remove(account.id);
      setNotice('平台配置已删除。');
      await loadAccounts();
    } catch (requestError) {
      setError(requestError.message);
    }
  }

  async function testConnection(account) {
    const testActions = {
      openai: window.tokenhub?.openai?.testConnection,
      openrouter: window.tokenhub?.openrouter?.testConnection,
      deepseek: window.tokenhub?.deepseek?.testConnection,
    };
    const action = testActions[account.provider_type];
    if (!action) {
      setNotice('该平台将在后续阶段接入。');
      setError('');
      return;
    }

    setTestingId(account.id);
    setNotice('');
    setError('');
    try {
      const result = await action(account.id);
      setNotice(result.message || '连接成功。');
      await loadAccounts();
    } catch (requestError) {
      const message = account.provider_type === 'openai' && requestError.message === 'API Key 无效，请检查是否复制完整。'
        ? 'OpenAI Key 无效，请检查是否复制完整。'
        : requestError.message;
      setError(message);
      await loadAccounts();
    } finally {
      setTestingId(null);
    }
  }

  return (
    <div className="page">
      <header className="page-header">
        <div><p className="eyebrow">账户</p><h1>平台管理</h1><p>密钥经 Windows 本机加密后保存，页面只显示脱敏结果。</p></div>
        <button className="primary-button" type="button" onClick={openCreate}>添加平台</button>
      </header>

      {error && <ErrorMessage title="无法完成操作" message={error} />}
      {notice && <div className="success-message" role="status">{notice}</div>}

      {formOpen && (
        <section className="panel form-panel" aria-labelledby="provider-form-title">
          <div className="form-panel-heading">
            <div><p className="eyebrow">{editingId ? '编辑配置' : '新平台'}</p><h2 id="provider-form-title">{editingId ? '更新平台信息' : '添加平台账号'}</h2></div>
            <button className="icon-button" type="button" aria-label="关闭" onClick={() => setFormOpen(false)}>×</button>
          </div>
          <form className="form-grid" onSubmit={submitForm}>
            <label><span>平台类型</span><select name="provider_type" value={form.provider_type} onChange={updateProviderType} disabled={Boolean(editingId)}>{PROVIDER_OPTIONS.map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label>
            <label><span>显示名称</span><input name="display_name" value={form.display_name} onChange={updateField} maxLength="80" required /></label>
            <label className="form-span-2"><span>API Key</span><input name="api_key" type="password" value={form.api_key} onChange={updateField} autoComplete="off" placeholder={editingId ? '留空表示不更换已保存的密钥' : '输入后将使用 Windows 本机加密'} /></label>
            <label className="form-span-2"><span>Base URL</span><input name="base_url" value={form.base_url} onChange={updateField} placeholder="可选，例如 https://api.example.com/v1" /></label>
            <label><span>监控模式</span><select name="monitor_mode" value={form.monitor_mode} onChange={updateField}>{MODE_OPTIONS.map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label>
            <label className="check-field"><input name="is_enabled" type="checkbox" checked={form.is_enabled} onChange={updateField} /><span>保存后立即启用</span></label>
            <div className="form-actions form-span-2"><button className="secondary-button" type="button" onClick={() => setFormOpen(false)}>取消</button><button className="primary-button" type="submit" disabled={saving}>{saving ? '保存中…' : '保存平台'}</button></div>
          </form>
        </section>
      )}

      <section className="account-list" aria-label="已添加的平台">
        {loading && <div className="panel loading-state">正在读取本地配置…</div>}
        {!loading && !accounts.length && <div className="panel empty-state"><span className="empty-icon">◇</span><h2>还没有平台账号</h2><p>添加平台后，密钥只会以加密形式保存在本机。</p></div>}
        {accounts.map((account) => (
          <article className="panel account-row" key={account.id}>
            <div className={`provider-logo provider-${account.provider_type}`}>{providerLabel(account.provider_type).slice(0, 2).toUpperCase()}</div>
            <div className="account-main">
              <div className="account-title"><h2>{account.display_name}</h2><StatusBadge label={account.is_enabled ? '已启用' : '已停用'} status={account.is_enabled ? 'success' : 'muted'} /></div>
              <p>{providerLabel(account.provider_type)} · {modeLabel(account.monitor_mode)}</p>
              <div className="credential-line"><code>{account.masked_api_key || '未设置 API Key'}</code><span>{account.base_url || '使用平台默认地址'}</span></div>
            </div>
            <div className="account-actions">
              <button className="text-action" type="button" onClick={() => testConnection(account)} disabled={testingId === account.id}>
                {testingId === account.id ? '测试中…' : '测试连接'}
              </button>
              <button className="text-action" type="button" onClick={() => openEdit(account)}>编辑</button>
              <button className="text-action" type="button" onClick={() => toggleAccount(account)}>{account.is_enabled ? '禁用' : '启用'}</button>
              <button className="text-action danger" type="button" onClick={() => removeAccount(account)}>删除</button>
            </div>
          </article>
        ))}
      </section>

      <div className="notice"><strong>安全边界</strong><span>API Key 不上传服务器、不写入日志；前端只接收类似 sk-****cdef 的脱敏值。</span></div>
    </div>
  );
}
