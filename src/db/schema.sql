PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS provider_accounts (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  provider_type TEXT NOT NULL,
  display_name TEXT NOT NULL,
  credential_ref TEXT,
  api_key_encrypted TEXT,
  masked_api_key TEXT,
  base_url TEXT,
  monitor_mode TEXT NOT NULL DEFAULT 'official_api'
    CHECK (monitor_mode IN ('official_api', 'local_proxy', 'manual')),
  status TEXT NOT NULL DEFAULT 'unconfigured',
  is_enabled INTEGER NOT NULL DEFAULT 1 CHECK (is_enabled IN (0, 1)),
  last_synced_at TEXT,
  last_refresh_at TEXT,
  last_status TEXT NOT NULL DEFAULT 'unknown'
    CHECK (last_status IN ('normal', 'error', 'unknown')),
  last_error TEXT,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS usage_records (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  provider_account_id INTEGER,
  request_id TEXT,
  model TEXT NOT NULL,
  input_tokens INTEGER NOT NULL DEFAULT 0 CHECK (input_tokens >= 0),
  output_tokens INTEGER NOT NULL DEFAULT 0 CHECK (output_tokens >= 0),
  total_tokens INTEGER NOT NULL DEFAULT 0 CHECK (total_tokens >= 0),
  request_count INTEGER NOT NULL DEFAULT 0 CHECK (request_count >= 0),
  cached_tokens INTEGER NOT NULL DEFAULT 0 CHECK (cached_tokens >= 0),
  reasoning_tokens INTEGER NOT NULL DEFAULT 0 CHECK (reasoning_tokens >= 0),
  cost_amount REAL DEFAULT 0 CHECK (cost_amount IS NULL OR cost_amount >= 0),
  cost_usd REAL DEFAULT 0 CHECK (cost_usd IS NULL OR cost_usd >= 0),
  cost_cny REAL DEFAULT 0 CHECK (cost_cny IS NULL OR cost_cny >= 0),
  currency TEXT NOT NULL DEFAULT 'USD',
  source TEXT NOT NULL DEFAULT 'sync',
  raw_usage_json TEXT,
  occurred_at TEXT NOT NULL,
  recorded_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (provider_account_id) REFERENCES provider_accounts(id) ON DELETE SET NULL
);

CREATE TABLE IF NOT EXISTS budget_rules (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  provider_account_id INTEGER,
  name TEXT NOT NULL,
  period TEXT NOT NULL DEFAULT 'monthly',
  limit_amount REAL NOT NULL CHECK (limit_amount >= 0),
  currency TEXT NOT NULL DEFAULT 'CNY',
  warning_percent INTEGER NOT NULL DEFAULT 80 CHECK (warning_percent BETWEEN 1 AND 100),
  is_enabled INTEGER NOT NULL DEFAULT 1 CHECK (is_enabled IN (0, 1)),
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (provider_account_id) REFERENCES provider_accounts(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS alerts (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  budget_rule_id INTEGER,
  type TEXT NOT NULL DEFAULT 'general',
  provider_name TEXT,
  period_key TEXT,
  level TEXT NOT NULL,
  title TEXT NOT NULL,
  message TEXT NOT NULL,
  is_read INTEGER NOT NULL DEFAULT 0 CHECK (is_read IN (0, 1)),
  triggered_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (budget_rule_id) REFERENCES budget_rules(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS model_prices (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  provider_type TEXT NOT NULL,
  model TEXT NOT NULL,
  input_price_per_million REAL NOT NULL DEFAULT 0,
  output_price_per_million REAL NOT NULL DEFAULT 0,
  currency TEXT NOT NULL DEFAULT 'USD',
  effective_from TEXT,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE (provider_type, model)
);

CREATE INDEX IF NOT EXISTS idx_usage_records_occurred_at ON usage_records(occurred_at);
CREATE INDEX IF NOT EXISTS idx_usage_records_provider ON usage_records(provider_account_id);
CREATE UNIQUE INDEX IF NOT EXISTS idx_usage_records_request_id ON usage_records(request_id);
CREATE INDEX IF NOT EXISTS idx_alerts_is_read ON alerts(is_read);
CREATE INDEX IF NOT EXISTS idx_alerts_budget_period ON alerts(budget_rule_id, type, level, period_key);
