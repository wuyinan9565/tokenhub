import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { DatabaseSync } from 'node:sqlite';
import { runMigrations } from './migrations.js';
import { sanitizeRawPayload } from '../services/usage-normalizer.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
let database = null;

function mapProvider(row) {
  if (!row) return null;
  return { ...row, is_enabled: Boolean(row.is_enabled) };
}

function mapBudget(row) {
  if (!row) return null;
  return { ...row, is_enabled: Boolean(row.is_enabled) };
}

function normalizeRawUsageJson(value) {
  if (!value) return null;
  if (typeof value === 'string') {
    try {
      return JSON.stringify(sanitizeRawPayload(JSON.parse(value)));
    } catch {
      return value;
    }
  }
  return JSON.stringify(sanitizeRawPayload(value));
}

function optionalNumber(value, fallback = null) {
  if (value === null || value === undefined || value === '') return fallback;
  const number = Number(value);
  return Number.isFinite(number) ? number : fallback;
}

export function initializeDatabase(databasePath) {
  if (database) return database;

  fs.mkdirSync(path.dirname(databasePath), { recursive: true });
  const schema = fs.readFileSync(path.join(__dirname, 'schema.sql'), 'utf8');

  database = new DatabaseSync(databasePath);
  database.exec('PRAGMA journal_mode = WAL;');
  database.exec('PRAGMA foreign_keys = ON;');
  database.exec('PRAGMA busy_timeout = 5000;');
  database.exec(schema);
  runMigrations(database);
  return database;
}

export function getDatabase() {
  if (!database) throw new Error('数据库尚未初始化');
  return database;
}

export function closeDatabase() {
  if (!database) return;
  database.close();
  database = null;
}

export function getProviderAccounts() {
  const rows = getDatabase().prepare(`
    SELECT id, provider_type, display_name, masked_api_key, base_url, monitor_mode,
           status, is_enabled, last_synced_at, last_refresh_at, last_status, last_error,
           created_at, updated_at
    FROM provider_accounts
    ORDER BY created_at DESC, id DESC
  `).all();
  return rows.map(mapProvider);
}

export function getProviderAccountById(id) {
  const row = getDatabase().prepare(`
    SELECT id, provider_type, display_name, masked_api_key, base_url, monitor_mode,
           status, is_enabled, last_synced_at, last_refresh_at, last_status, last_error,
           created_at, updated_at
    FROM provider_accounts WHERE id = ?
  `).get(Number(id));
  return mapProvider(row);
}

export function getProviderAccountSecretById(id) {
  const row = getDatabase().prepare(`
    SELECT id, provider_type, display_name, api_key_encrypted, masked_api_key, base_url,
           monitor_mode, status, is_enabled, last_synced_at, last_refresh_at, last_status,
           last_error, created_at, updated_at
    FROM provider_accounts WHERE id = ?
  `).get(Number(id));
  return row ? { ...row, is_enabled: Boolean(row.is_enabled) } : null;
}

export function getOpenAIProviderAccountsForRefresh() {
  return getProviderAccountsForRefresh('openai');
}

export function getProviderAccountsForRefresh(providerType) {
  const rows = getDatabase().prepare(`
    SELECT id, provider_type, display_name, api_key_encrypted, masked_api_key, base_url,
           monitor_mode, status, is_enabled, last_synced_at, last_refresh_at, last_status,
           last_error, created_at, updated_at
    FROM provider_accounts
    WHERE provider_type = ? AND is_enabled = 1
    ORDER BY created_at DESC, id DESC
  `).all(providerType);
  return rows.map((row) => ({ ...row, is_enabled: Boolean(row.is_enabled) }));
}

export function getProviderAccountSecretsByType(providerType) {
  const rows = getDatabase().prepare(`
    SELECT id, provider_type, display_name, api_key_encrypted, masked_api_key, base_url,
           monitor_mode, status, is_enabled, last_synced_at, last_refresh_at, last_status,
           last_error, created_at, updated_at
    FROM provider_accounts
    WHERE provider_type = ?
    ORDER BY is_enabled DESC, created_at DESC, id DESC
  `).all(providerType);
  return rows.map((row) => ({ ...row, is_enabled: Boolean(row.is_enabled) }));
}

export function updateProviderLastRefresh(id, data = {}) {
  const result = getDatabase().prepare(`
    UPDATE provider_accounts SET
      last_refresh_at = ?,
      last_status = ?,
      last_error = ?,
      last_synced_at = ?,
      status = CASE WHEN ? = 'normal' THEN 'configured' ELSE status END,
      updated_at = CURRENT_TIMESTAMP
    WHERE id = ?
  `).run(
    data.last_refresh_at ?? new Date().toISOString(),
    data.last_status ?? 'unknown',
    data.last_error ?? null,
    data.last_refresh_at ?? new Date().toISOString(),
    data.last_status ?? 'unknown',
    Number(id),
  );
  if (!result.changes) throw new Error('未找到要更新的平台账号');
  return getProviderAccountById(id);
}

export function addProviderAccount(data) {
  const result = getDatabase().prepare(`
    INSERT INTO provider_accounts (
      provider_type, display_name, api_key_encrypted, masked_api_key, base_url,
      monitor_mode, status, is_enabled
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    data.provider_type,
    data.display_name,
    data.api_key_encrypted ?? null,
    data.masked_api_key ?? null,
    data.base_url ?? null,
    data.monitor_mode,
    data.api_key_encrypted ? 'configured' : 'unconfigured',
    data.is_enabled ? 1 : 0,
  );
  return getProviderAccountById(Number(result.lastInsertRowid));
}

export function updateProviderAccount(id, data) {
  const result = getDatabase().prepare(`
    UPDATE provider_accounts SET
      display_name = ?,
      base_url = ?,
      monitor_mode = ?,
      is_enabled = ?,
      api_key_encrypted = COALESCE(?, api_key_encrypted),
      masked_api_key = COALESCE(?, masked_api_key),
      status = CASE WHEN ? IS NOT NULL THEN 'configured' ELSE status END,
      updated_at = CURRENT_TIMESTAMP
    WHERE id = ?
  `).run(
    data.display_name,
    data.base_url ?? null,
    data.monitor_mode,
    data.is_enabled ? 1 : 0,
    data.api_key_encrypted ?? null,
    data.masked_api_key ?? null,
    data.api_key_encrypted ?? null,
    Number(id),
  );
  if (!result.changes) throw new Error('未找到要更新的平台账号');
  return getProviderAccountById(id);
}

export function deleteProviderAccount(id) {
  const result = getDatabase().prepare('DELETE FROM provider_accounts WHERE id = ?').run(Number(id));
  if (!result.changes) throw new Error('未找到要删除的平台账号');
  return { id: Number(id), deleted: true };
}

export function getBudgetRules() {
  const rows = getDatabase().prepare(`
    SELECT b.id, b.provider_account_id, b.name, b.period, b.limit_amount, b.currency,
           b.warning_percent, b.is_enabled, b.created_at, b.updated_at,
           p.display_name AS provider_name
    FROM budget_rules b
    LEFT JOIN provider_accounts p ON p.id = b.provider_account_id
    ORDER BY b.created_at DESC, b.id DESC
  `).all();
  return rows.map(mapBudget);
}

export function saveBudgetRule(data) {
  if (data.id) {
    const result = getDatabase().prepare(`
      UPDATE budget_rules SET
        provider_account_id = ?, name = ?, period = ?, limit_amount = ?,
        currency = ?, warning_percent = ?, is_enabled = ?, updated_at = CURRENT_TIMESTAMP
      WHERE id = ?
    `).run(
      data.provider_account_id ?? null,
      data.name,
      data.period,
      data.limit_amount,
      data.currency,
      data.warning_percent,
      data.is_enabled ? 1 : 0,
      Number(data.id),
    );
    if (!result.changes) throw new Error('未找到要更新的预算规则');
    return getBudgetRules().find((item) => item.id === Number(data.id));
  }

  const result = getDatabase().prepare(`
    INSERT INTO budget_rules (
      provider_account_id, name, period, limit_amount, currency, warning_percent, is_enabled
    ) VALUES (?, ?, ?, ?, ?, ?, ?)
  `).run(
    data.provider_account_id ?? null,
    data.name,
    data.period,
    data.limit_amount,
    data.currency,
    data.warning_percent,
    data.is_enabled ? 1 : 0,
  );
  return getBudgetRules().find((item) => item.id === Number(result.lastInsertRowid));
}

export function getUsageRecords(filters = {}) {
  const conditions = [];
  const values = [];

  if (filters.provider_account_id) {
    conditions.push('u.provider_account_id = ?');
    values.push(Number(filters.provider_account_id));
  }
  if (filters.range === 'today') conditions.push("date(u.occurred_at, 'localtime') = date('now', 'localtime')");
  if (filters.range === 'month') conditions.push("datetime(u.occurred_at) >= datetime('now', 'start of month')");
  if (filters.source) {
    conditions.push('u.source = ?');
    values.push(String(filters.source));
  }

  const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
  const limit = Math.min(Math.max(Number(filters.limit) || 200, 1), 500);
  const rows = getDatabase().prepare(`
    SELECT u.id, u.provider_account_id, p.display_name AS provider_name,
           p.provider_type, u.request_id, u.model, u.input_tokens, u.output_tokens,
           u.total_tokens, u.request_count, u.cached_tokens, u.reasoning_tokens,
           u.cost_amount, u.cost_usd, u.cost_cny, u.currency, u.source, u.raw_usage_json,
           u.occurred_at, u.recorded_at, u.created_at
    FROM usage_records u
    LEFT JOIN provider_accounts p ON p.id = u.provider_account_id
    ${where}
    ORDER BY u.occurred_at DESC, u.id DESC
    LIMIT ?
  `).all(...values, limit);
  return rows;
}

export function addUsageRecord(data) {
  const inputTokens = Number(data.input_tokens) || 0;
  const outputTokens = Number(data.output_tokens) || 0;
  const totalTokens = Number(data.total_tokens) || inputTokens + outputTokens;
  const costUsd = optionalNumber(data.cost_usd, optionalNumber(data.cost_amount, null));
  const currency = data.currency ?? 'USD';
  const costAmount = optionalNumber(data.cost_amount, costUsd);
  const costCny = optionalNumber(data.cost_cny, null);
  const rawUsageJson = normalizeRawUsageJson(data.raw_usage_json);

  if (data.request_id) {
    const result = getDatabase().prepare(`
      INSERT INTO usage_records (
        provider_account_id, request_id, model, input_tokens, output_tokens,
        total_tokens, request_count, cached_tokens, reasoning_tokens, cost_amount,
        cost_usd, cost_cny, currency, source, raw_usage_json, occurred_at, recorded_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(request_id) DO UPDATE SET
        provider_account_id = excluded.provider_account_id,
        model = excluded.model,
        input_tokens = excluded.input_tokens,
        output_tokens = excluded.output_tokens,
        total_tokens = excluded.total_tokens,
        request_count = excluded.request_count,
        cached_tokens = excluded.cached_tokens,
        reasoning_tokens = excluded.reasoning_tokens,
        cost_amount = excluded.cost_amount,
        cost_usd = excluded.cost_usd,
        cost_cny = excluded.cost_cny,
        currency = excluded.currency,
        source = excluded.source,
        raw_usage_json = excluded.raw_usage_json,
        occurred_at = excluded.occurred_at,
        recorded_at = excluded.recorded_at
    `).run(
      data.provider_account_id ?? null,
      data.request_id,
      data.model || 'unknown',
      inputTokens,
      outputTokens,
      totalTokens,
      Number(data.request_count) || 0,
      Number(data.cached_tokens) || 0,
      Number(data.reasoning_tokens) || 0,
      costAmount,
      costUsd,
      costCny,
      currency,
      data.source ?? 'manual',
      rawUsageJson,
      data.occurred_at ?? new Date().toISOString(),
      data.recorded_at ?? new Date().toISOString(),
    );
    return { id: Number(result.lastInsertRowid || 0), upserted: true };
  }

  const result = getDatabase().prepare(`
    INSERT INTO usage_records (
      provider_account_id, request_id, model, input_tokens, output_tokens,
      total_tokens, request_count, cached_tokens, reasoning_tokens, cost_amount,
      cost_usd, cost_cny, currency, source, raw_usage_json, occurred_at, recorded_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    data.provider_account_id ?? null,
    data.request_id ?? null,
    data.model || 'unknown',
    inputTokens,
    outputTokens,
    totalTokens,
    Number(data.request_count) || 0,
    Number(data.cached_tokens) || 0,
    Number(data.reasoning_tokens) || 0,
    costAmount,
    costUsd,
    costCny,
    currency,
    data.source ?? 'manual',
    rawUsageJson,
    data.occurred_at ?? new Date().toISOString(),
    data.recorded_at ?? new Date().toISOString(),
  );
  return { id: Number(result.lastInsertRowid) };
}

export function getUsageSummary(filters = {}) {
  const conditions = [];
  const values = [];

  if (filters.provider_account_id) {
    conditions.push('provider_account_id = ?');
    values.push(Number(filters.provider_account_id));
  }
  if (filters.source) {
    conditions.push('source = ?');
    values.push(String(filters.source));
  }
  if (filters.range === 'today') conditions.push("date(occurred_at, 'localtime') = date('now', 'localtime')");
  if (filters.range === 'month') conditions.push("datetime(occurred_at) >= datetime('now', 'start of month')");

  const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
  const row = getDatabase().prepare(`
    SELECT
      COALESCE(SUM(request_count), 0) AS request_count,
      COALESCE(SUM(input_tokens), 0) AS input_tokens,
      COALESCE(SUM(output_tokens), 0) AS output_tokens,
      COALESCE(SUM(cached_tokens), 0) AS cached_tokens,
      COALESCE(SUM(total_tokens), 0) AS total_tokens,
      SUM(cost_usd) AS cost_usd,
      SUM(cost_cny) AS cost_cny,
      COUNT(*) AS record_count
    FROM usage_records
    ${where}
  `).get(...values);

  return {
    request_count: Number(row?.request_count ?? 0),
    input_tokens: Number(row?.input_tokens ?? 0),
    output_tokens: Number(row?.output_tokens ?? 0),
    cached_tokens: Number(row?.cached_tokens ?? 0),
    total_tokens: Number(row?.total_tokens ?? 0),
    cost_usd: row?.cost_usd === null || row?.cost_usd === undefined ? null : Number(row.cost_usd),
    cost_cny: row?.cost_cny === null || row?.cost_cny === undefined ? null : Number(row.cost_cny),
    record_count: Number(row?.record_count ?? 0),
  };
}

export function addAlert(data) {
  const result = getDatabase().prepare(`
    INSERT INTO alerts (
      budget_rule_id, type, provider_name, period_key, level, title, message,
      is_read, triggered_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    data.budget_rule_id ?? null,
    data.type ?? 'general',
    data.provider_name ?? null,
    data.period_key ?? null,
    data.level,
    data.title,
    data.message,
    data.is_read ? 1 : 0,
    data.triggered_at ?? new Date().toISOString(),
  );
  return { id: Number(result.lastInsertRowid) };
}

export function getAlerts() {
  return getDatabase().prepare(`
    SELECT id, budget_rule_id, type, provider_name, period_key, level, title,
           message, is_read, triggered_at, created_at
    FROM alerts ORDER BY triggered_at DESC, id DESC
  `).all().map((item) => ({ ...item, is_read: Boolean(item.is_read) }));
}

export function getRecentAlerts(limit = 10) {
  const safeLimit = Math.min(Math.max(Number(limit) || 10, 1), 100);
  return getDatabase().prepare(`
    SELECT id, budget_rule_id, type, provider_name, period_key, level, title,
           message, is_read, triggered_at, created_at
    FROM alerts
    ORDER BY triggered_at DESC, id DESC
    LIMIT ?
  `).all(safeLimit).map((item) => ({ ...item, is_read: Boolean(item.is_read) }));
}

export function findAlertByDedupe({ budget_rule_id, type, level, period_key }) {
  return getDatabase().prepare(`
    SELECT id, budget_rule_id, type, provider_name, period_key, level, title,
           message, is_read, triggered_at, created_at
    FROM alerts
    WHERE budget_rule_id IS ?
      AND type = ?
      AND level = ?
      AND period_key = ?
    LIMIT 1
  `).get(
    budget_rule_id ?? null,
    type,
    level,
    period_key,
  );
}

export function markAlertRead(id) {
  const result = getDatabase().prepare('UPDATE alerts SET is_read = 1 WHERE id = ?').run(Number(id));
  if (!result.changes) throw new Error('未找到要标记的提醒');
  return { id: Number(id), is_read: true };
}
