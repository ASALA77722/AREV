/**
 * AREV — accès base de données.
 *
 * Choix d'implémentation : PostgreSQL est le SGBD cible du cahier des charges
 * (voir docs/ARCHITECTURE.md pour le schéma PostgreSQL et la stratégie de
 * migration). L'environnement d'exécution de référence fournit `node:sqlite`,
 * embarqué et sans dépendance native : la couche d'accès ci-dessous utilise la
 * même sémantique SQL (contraintes, index, clés étrangères, transactions) et
 * isole tout le SQL dans ce fichier, ce qui rend le portage direct.
 */
import { DatabaseSync } from 'node:sqlite';
import { config, ensureDataDir } from '../config.js';

ensureDataDir();

export const db = new DatabaseSync(config.dbPath);

db.exec('PRAGMA journal_mode = WAL;');
db.exec('PRAGMA foreign_keys = ON;');
db.exec('PRAGMA busy_timeout = 5000;');

const MIGRATIONS: { version: number; sql: string }[] = [
  {
    version: 1,
    sql: `
    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      email TEXT NOT NULL UNIQUE,
      display_name TEXT NOT NULL,
      password_hash TEXT NOT NULL,
      role TEXT NOT NULL DEFAULT 'user' CHECK (role IN ('user','moderator','admin')),
      locale TEXT NOT NULL DEFAULT 'en',
      theme TEXT NOT NULL DEFAULT 'dark' CHECK (theme IN ('dark','light')),
      accent TEXT,
      currency TEXT NOT NULL DEFAULT 'USD',
      reduce_motion INTEGER NOT NULL DEFAULT 0,
      notify_price_alerts INTEGER NOT NULL DEFAULT 1,
      notify_weekly_digest INTEGER NOT NULL DEFAULT 0,
      email_verified INTEGER NOT NULL DEFAULT 0,
      two_factor_enabled INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      last_seen_at TEXT
    );

    CREATE TABLE IF NOT EXISTS sessions (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      token_hash TEXT NOT NULL UNIQUE,
      csrf_token TEXT NOT NULL,
      user_agent TEXT,
      ip TEXT,
      created_at TEXT NOT NULL,
      last_used_at TEXT NOT NULL,
      expires_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_sessions_user ON sessions(user_id);
    CREATE INDEX IF NOT EXISTS idx_sessions_expiry ON sessions(expires_at);

    CREATE TABLE IF NOT EXISTS password_resets (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      token_hash TEXT NOT NULL,
      created_at TEXT NOT NULL,
      expires_at TEXT NOT NULL,
      used_at TEXT
    );

    CREATE TABLE IF NOT EXISTS watchlist (
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      asset_id TEXT NOT NULL,
      added_at TEXT NOT NULL,
      PRIMARY KEY (user_id, asset_id)
    );

    CREATE TABLE IF NOT EXISTS alerts (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      asset_id TEXT,
      kind TEXT NOT NULL,
      threshold REAL NOT NULL,
      active INTEGER NOT NULL DEFAULT 1,
      note TEXT,
      created_at TEXT NOT NULL,
      triggered_at TEXT
    );
    CREATE INDEX IF NOT EXISTS idx_alerts_user ON alerts(user_id);

    CREATE TABLE IF NOT EXISTS portfolios (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      name TEXT NOT NULL,
      currency TEXT NOT NULL DEFAULT 'USD',
      cash REAL NOT NULL,
      initial_cash REAL NOT NULL,
      fee_bps REAL NOT NULL DEFAULT 10,
      created_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_portfolios_user ON portfolios(user_id);

    CREATE TABLE IF NOT EXISTS positions (
      portfolio_id TEXT NOT NULL REFERENCES portfolios(id) ON DELETE CASCADE,
      asset_id TEXT NOT NULL,
      quantity REAL NOT NULL,
      avg_cost REAL NOT NULL,
      PRIMARY KEY (portfolio_id, asset_id)
    );

    CREATE TABLE IF NOT EXISTS portfolio_transactions (
      id TEXT PRIMARY KEY,
      portfolio_id TEXT NOT NULL REFERENCES portfolios(id) ON DELETE CASCADE,
      asset_id TEXT NOT NULL,
      asset_symbol TEXT NOT NULL,
      side TEXT NOT NULL CHECK (side IN ('buy','sell')),
      quantity REAL NOT NULL,
      price REAL NOT NULL,
      fee REAL NOT NULL,
      total REAL NOT NULL,
      note TEXT,
      at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_tx_portfolio ON portfolio_transactions(portfolio_id, at DESC);

    CREATE TABLE IF NOT EXISTS tickets (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      subject TEXT NOT NULL,
      category TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open','pending','resolved','closed')),
      priority TEXT NOT NULL DEFAULT 'normal' CHECK (priority IN ('low','normal','high')),
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_tickets_user ON tickets(user_id);

    CREATE TABLE IF NOT EXISTS ticket_messages (
      id TEXT PRIMARY KEY,
      ticket_id TEXT NOT NULL REFERENCES tickets(id) ON DELETE CASCADE,
      author_id TEXT NOT NULL,
      author_role TEXT NOT NULL,
      body TEXT NOT NULL,
      created_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_ticket_messages ON ticket_messages(ticket_id, created_at);

    CREATE TABLE IF NOT EXISTS saved_chart_configs (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      name TEXT NOT NULL,
      payload TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS news_favorites (
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      news_id TEXT NOT NULL,
      added_at TEXT NOT NULL,
      PRIMARY KEY (user_id, news_id)
    );

    CREATE TABLE IF NOT EXISTS audit_log (
      id TEXT PRIMARY KEY,
      actor_id TEXT,
      actor_email TEXT,
      action TEXT NOT NULL,
      target TEXT,
      meta TEXT,
      ip TEXT,
      at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_audit_at ON audit_log(at DESC);

    CREATE TABLE IF NOT EXISTS kv_cache (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL,
      created_at TEXT NOT NULL,
      expires_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS provider_state (
      id TEXT PRIMARY KEY,
      last_success_at TEXT,
      last_error_at TEXT,
      last_error TEXT,
      latency_ms INTEGER,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS asset_verification (
      asset_id TEXT PRIMARY KEY,
      status TEXT NOT NULL,
      note TEXT,
      reviewed_by TEXT,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS service_settings (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );
    `,
  },
];

function migrate(): void {
  db.exec('CREATE TABLE IF NOT EXISTS schema_migrations (version INTEGER PRIMARY KEY, applied_at TEXT NOT NULL);');
  const applied = new Set(
    (db.prepare('SELECT version FROM schema_migrations').all() as { version: number }[]).map((r) => r.version),
  );
  for (const m of MIGRATIONS) {
    if (applied.has(m.version)) continue;
    db.exec('BEGIN');
    try {
      db.exec(m.sql);
      db.prepare('INSERT INTO schema_migrations (version, applied_at) VALUES (?, ?)').run(
        m.version,
        new Date().toISOString(),
      );
      db.exec('COMMIT');
    } catch (err) {
      db.exec('ROLLBACK');
      throw err;
    }
  }
}

migrate();

/** Helpers typés au-dessus de DatabaseSync. */
export const sql = {
  all<T>(query: string, ...params: unknown[]): T[] {
    return db.prepare(query).all(...(params as never[])) as T[];
  },
  get<T>(query: string, ...params: unknown[]): T | undefined {
    return db.prepare(query).get(...(params as never[])) as T | undefined;
  },
  run(query: string, ...params: unknown[]): { changes: number; lastInsertRowid: number | bigint } {
    return db.prepare(query).run(...(params as never[])) as { changes: number; lastInsertRowid: number | bigint };
  },
  transaction<T>(fn: () => T): T {
    db.exec('BEGIN IMMEDIATE');
    try {
      const out = fn();
      db.exec('COMMIT');
      return out;
    } catch (err) {
      db.exec('ROLLBACK');
      throw err;
    }
  },
};

// ── Cache persistant ────────────────────────────────────────────────────────
export const cache = {
  get<T>(key: string): { value: T; createdAt: string; expiresAt: string } | null {
    const row = sql.get<{ value: string; created_at: string; expires_at: string }>(
      'SELECT value, created_at, expires_at FROM kv_cache WHERE key = ?',
      key,
    );
    if (!row) return null;
    try {
      return { value: JSON.parse(row.value) as T, createdAt: row.created_at, expiresAt: row.expires_at };
    } catch {
      return null;
    }
  },
  set(key: string, value: unknown, ttlMs: number): void {
    const now = Date.now();
    sql.run(
      `INSERT INTO kv_cache (key, value, created_at, expires_at) VALUES (?, ?, ?, ?)
       ON CONFLICT(key) DO UPDATE SET value = excluded.value, created_at = excluded.created_at, expires_at = excluded.expires_at`,
      key,
      JSON.stringify(value),
      new Date(now).toISOString(),
      new Date(now + ttlMs).toISOString(),
    );
  },
  delete(key: string): void {
    sql.run('DELETE FROM kv_cache WHERE key = ?', key);
  },
  purgeExpired(): number {
    return sql.run('DELETE FROM kv_cache WHERE expires_at < ?', new Date().toISOString()).changes;
  },
};

export const providerState = {
  record(id: string, ok: boolean, latencyMs: number, error?: string): void {
    const now = new Date().toISOString();
    sql.run(
      `INSERT INTO provider_state (id, last_success_at, last_error_at, last_error, latency_ms, updated_at)
       VALUES (?, ?, ?, ?, ?, ?)
       ON CONFLICT(id) DO UPDATE SET
         last_success_at = COALESCE(excluded.last_success_at, provider_state.last_success_at),
         last_error_at = COALESCE(excluded.last_error_at, provider_state.last_error_at),
         last_error = CASE WHEN excluded.last_error IS NULL THEN NULL ELSE excluded.last_error END,
         latency_ms = excluded.latency_ms,
         updated_at = excluded.updated_at`,
      id,
      ok ? now : null,
      ok ? null : now,
      ok ? null : (error ?? 'unknown error'),
      Math.round(latencyMs),
      now,
    );
  },
  all(): Record<string, { lastSuccessAt: string | null; lastErrorAt: string | null; lastError: string | null; latencyMs: number | null }> {
    const rows = sql.all<{
      id: string;
      last_success_at: string | null;
      last_error_at: string | null;
      last_error: string | null;
      latency_ms: number | null;
    }>('SELECT * FROM provider_state');
    const out: Record<string, { lastSuccessAt: string | null; lastErrorAt: string | null; lastError: string | null; latencyMs: number | null }> = {};
    for (const r of rows) {
      out[r.id] = {
        lastSuccessAt: r.last_success_at,
        lastErrorAt: r.last_error_at,
        lastError: r.last_error,
        latencyMs: r.latency_ms,
      };
    }
    return out;
  },
};

export const audit = {
  log(entry: {
    actorId?: string | null;
    actorEmail?: string | null;
    action: string;
    target?: string | null;
    meta?: unknown;
    ip?: string | null;
  }): void {
    sql.run(
      'INSERT INTO audit_log (id, actor_id, actor_email, action, target, meta, ip, at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
      `aud_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`,
      entry.actorId ?? null,
      entry.actorEmail ?? null,
      entry.action,
      entry.target ?? null,
      entry.meta ? JSON.stringify(entry.meta) : null,
      entry.ip ?? null,
      new Date().toISOString(),
    );
  },
};
