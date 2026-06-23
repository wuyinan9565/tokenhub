const CURRENT_SCHEMA_VERSION = 5;

function hasColumn(database, table, column) {
  return database.prepare(`PRAGMA table_info(${table})`).all().some((item) => item.name === column);
}

function addColumnIfMissing(database, table, column, definition) {
  if (!hasColumn(database, table, column)) {
    database.exec(`ALTER TABLE ${table} ADD COLUMN ${column} ${definition};`);
  }
}

export function runMigrations(database) {
  const row = database.prepare('PRAGMA user_version').get();
  const currentVersion = row.user_version ?? 0;

  if (currentVersion < 2) {
    database.exec('BEGIN IMMEDIATE;');
    try {
      addColumnIfMissing(database, 'provider_accounts', 'api_key_encrypted', 'TEXT');
      addColumnIfMissing(database, 'provider_accounts', 'masked_api_key', 'TEXT');
      addColumnIfMissing(database, 'provider_accounts', 'base_url', 'TEXT');
      addColumnIfMissing(
        database,
        'provider_accounts',
        'monitor_mode',
        "TEXT NOT NULL DEFAULT 'official_api' CHECK (monitor_mode IN ('official_api', 'local_proxy', 'manual'))",
      );
      database.exec('PRAGMA user_version = 2;');
      database.exec('COMMIT;');
    } catch (error) {
      database.exec('ROLLBACK;');
      throw error;
    }
  }

  if (currentVersion < 3) {
    database.exec('BEGIN IMMEDIATE;');
    try {
      addColumnIfMissing(database, 'provider_accounts', 'last_refresh_at', 'TEXT');
      addColumnIfMissing(
        database,
        'provider_accounts',
        'last_status',
        "TEXT NOT NULL DEFAULT 'unknown' CHECK (last_status IN ('normal', 'error', 'unknown'))",
      );
      addColumnIfMissing(database, 'provider_accounts', 'last_error', 'TEXT');

      addColumnIfMissing(database, 'usage_records', 'request_count', 'INTEGER NOT NULL DEFAULT 0 CHECK (request_count >= 0)');
      addColumnIfMissing(database, 'usage_records', 'cached_tokens', 'INTEGER NOT NULL DEFAULT 0 CHECK (cached_tokens >= 0)');
      addColumnIfMissing(database, 'usage_records', 'reasoning_tokens', 'INTEGER NOT NULL DEFAULT 0 CHECK (reasoning_tokens >= 0)');
      addColumnIfMissing(database, 'usage_records', 'cost_usd', 'REAL NOT NULL DEFAULT 0 CHECK (cost_usd >= 0)');
      addColumnIfMissing(database, 'usage_records', 'cost_cny', 'REAL NOT NULL DEFAULT 0 CHECK (cost_cny >= 0)');
      addColumnIfMissing(database, 'usage_records', 'raw_usage_json', 'TEXT');
      addColumnIfMissing(database, 'usage_records', 'recorded_at', 'TEXT');

      database.exec('CREATE UNIQUE INDEX IF NOT EXISTS idx_usage_records_request_id ON usage_records(request_id);');
      database.exec('PRAGMA user_version = 3;');
      database.exec('COMMIT;');
    } catch (error) {
      database.exec('ROLLBACK;');
      throw error;
    }
  }

  if (currentVersion < 4) {
    database.exec('PRAGMA foreign_keys = OFF;');
    database.exec('BEGIN IMMEDIATE;');
    try {
      database.exec(`
        CREATE TABLE IF NOT EXISTS usage_records_v4 (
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
      `);
      database.exec(`
        INSERT INTO usage_records_v4 (
          id, provider_account_id, request_id, model, input_tokens, output_tokens,
          total_tokens, request_count, cached_tokens, reasoning_tokens, cost_amount,
          cost_usd, cost_cny, currency, source, raw_usage_json, occurred_at,
          recorded_at, created_at
        )
        SELECT
          id, provider_account_id, request_id, model, input_tokens, output_tokens,
          total_tokens, request_count, cached_tokens, reasoning_tokens, cost_amount,
          cost_usd, cost_cny, currency, source, raw_usage_json, occurred_at,
          COALESCE(recorded_at, created_at), created_at
        FROM usage_records;
      `);
      database.exec('DROP TABLE usage_records;');
      database.exec('ALTER TABLE usage_records_v4 RENAME TO usage_records;');
      database.exec('CREATE INDEX IF NOT EXISTS idx_usage_records_occurred_at ON usage_records(occurred_at);');
      database.exec('CREATE INDEX IF NOT EXISTS idx_usage_records_provider ON usage_records(provider_account_id);');
      database.exec('CREATE UNIQUE INDEX IF NOT EXISTS idx_usage_records_request_id ON usage_records(request_id);');
      database.exec('PRAGMA user_version = 4;');
      database.exec('COMMIT;');
    } catch (error) {
      database.exec('ROLLBACK;');
      throw error;
    } finally {
      database.exec('PRAGMA foreign_keys = ON;');
    }
  }

  if (currentVersion < 5) {
    database.exec('BEGIN IMMEDIATE;');
    try {
      addColumnIfMissing(database, 'alerts', 'type', "TEXT NOT NULL DEFAULT 'general'");
      addColumnIfMissing(database, 'alerts', 'provider_name', 'TEXT');
      addColumnIfMissing(database, 'alerts', 'period_key', 'TEXT');
      database.exec('CREATE INDEX IF NOT EXISTS idx_alerts_budget_period ON alerts(budget_rule_id, type, level, period_key);');
      database.exec('PRAGMA user_version = 5;');
      database.exec('COMMIT;');
    } catch (error) {
      database.exec('ROLLBACK;');
      throw error;
    }
  }

  if (currentVersion >= CURRENT_SCHEMA_VERSION) return;
}
