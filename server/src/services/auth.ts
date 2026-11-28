/**
 * AREV — authentification et sessions.
 *  - Mots de passe : scrypt + sel (jamais en clair).
 *  - Sessions : jeton opaque de 256 bits en cookie HttpOnly + SameSite=Lax ;
 *    seul le SHA-256 du jeton est stocké en base (révocation possible).
 *  - CSRF : jeton par session, requis sur toute mutation (double soumission).
 *  - Verrouillage progressif des tentatives de connexion par IP + e-mail.
 */
import type { PublicUser, Role } from '@arev/shared';
import { config } from '../config.js';
import { audit, sql } from '../db/index.js';
import { hashPassword, newId, randomToken, sha256, verifyPassword, passwordIssue } from '../security/crypto.js';

export interface UserRow {
  id: string;
  email: string;
  display_name: string;
  password_hash: string;
  role: Role;
  locale: string;
  theme: 'dark' | 'light';
  accent: string | null;
  currency: string;
  reduce_motion: number;
  notify_price_alerts: number;
  notify_weekly_digest: number;
  email_verified: number;
  two_factor_enabled: number;
  created_at: string;
  updated_at: string;
  last_seen_at: string | null;
}

export function toPublicUser(u: UserRow): PublicUser {
  return {
    id: u.id,
    email: u.email,
    displayName: u.display_name,
    role: u.role,
    createdAt: u.created_at,
    locale: u.locale,
    accent: u.accent,
    theme: u.theme,
    emailVerified: Boolean(u.email_verified),
    twoFactorEnabled: Boolean(u.two_factor_enabled),
  };
}

export class AuthError extends Error {
  constructor(
    public code: string,
    message: string,
    public status = 400,
  ) {
    super(message);
  }
}

const attemptBuckets = new Map<string, { count: number; until: number }>();

function throttleKey(ip: string, email: string): string {
  return `${ip}|${email.toLowerCase()}`;
}

function checkThrottle(key: string): void {
  const b = attemptBuckets.get(key);
  if (b && b.until > Date.now() && b.count >= 6) {
    const seconds = Math.ceil((b.until - Date.now()) / 1000);
    throw new AuthError('too_many_attempts', `Too many attempts. Try again in ${seconds}s.`, 429);
  }
}

function registerFailure(key: string): void {
  const now = Date.now();
  const b = attemptBuckets.get(key) ?? { count: 0, until: now };
  b.count += 1;
  // Fenêtre glissante de 15 minutes après 6 échecs.
  b.until = now + 15 * 60_000;
  attemptBuckets.set(key, b);
}

function clearFailures(key: string): void {
  attemptBuckets.delete(key);
}

export interface SessionContext {
  sessionId: string;
  userId: string;
  csrfToken: string;
  expiresAt: string;
  user: UserRow;
}

export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

export function findByEmail(email: string): UserRow | undefined {
  return sql.get<UserRow>('SELECT * FROM users WHERE email = ?', normalizeEmail(email));
}

export function findById(id: string): UserRow | undefined {
  return sql.get<UserRow>('SELECT * FROM users WHERE id = ?', id);
}

export async function createUser(input: {
  email: string;
  password: string;
  displayName: string;
  role?: Role;
  locale?: string;
}): Promise<UserRow> {
  const email = normalizeEmail(input.email);
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) throw new AuthError('invalid_email', 'Invalid email address.');
  const issue = passwordIssue(input.password);
  if (issue) throw new AuthError('weak_password', issue);
  if (findByEmail(email)) throw new AuthError('email_taken', 'This email is already registered.', 409);
  const now = new Date().toISOString();
  const id = newId('usr');
  const hash = await hashPassword(input.password);
  sql.run(
    `INSERT INTO users (id, email, display_name, password_hash, role, locale, theme, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, 'dark', ?, ?)`,
    id,
    email,
    input.displayName.trim().slice(0, 80) || email.split('@')[0],
    hash,
    input.role ?? 'user',
    input.locale ?? 'en',
    now,
    now,
  );
  audit.log({ actorId: id, actorEmail: email, action: 'auth.register', target: id });
  return findById(id)!;
}

export async function authenticate(email: string, password: string, ip: string): Promise<UserRow> {
  const key = throttleKey(ip, email);
  checkThrottle(key);
  const user = findByEmail(email);
  // Comparaison même si l'utilisateur n'existe pas (temps constant).
  const hash = user?.password_hash ?? 'scrypt$16384$8$1$AAAAAAAAAAAAAAAAAAAAAA$AAAAAAAAAAAAAAAAAAAAAA';
  const ok = await verifyPassword(password, hash);
  if (!user || !ok) {
    registerFailure(key);
    audit.log({ actorEmail: normalizeEmail(email), action: 'auth.login_failed', ip });
    throw new AuthError('invalid_credentials', 'Incorrect email or password.', 401);
  }
  clearFailures(key);
  return user;
}

export function createSession(user: UserRow, meta: { ip: string; userAgent: string }): { token: string; session: SessionContext } {
  const token = randomToken(32);
  const csrfToken = randomToken(24);
  const id = newId('ses');
  const now = new Date();
  const expires = new Date(now.getTime() + config.sessionTtlMs);
  sql.run(
    `INSERT INTO sessions (id, user_id, token_hash, csrf_token, user_agent, ip, created_at, last_used_at, expires_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    id,
    user.id,
    sha256(token),
    csrfToken,
    meta.userAgent.slice(0, 300),
    meta.ip,
    now.toISOString(),
    now.toISOString(),
    expires.toISOString(),
  );
  sql.run('UPDATE users SET last_seen_at = ? WHERE id = ?', now.toISOString(), user.id);
  return {
    token,
    session: { sessionId: id, userId: user.id, csrfToken, expiresAt: expires.toISOString(), user },
  };
}

interface SessionRow {
  id: string;
  user_id: string;
  csrf_token: string;
  expires_at: string;
}

export function resolveSession(token: string | undefined): SessionContext | null {
  if (!token) return null;
  const row = sql.get<SessionRow>(
    'SELECT id, user_id, csrf_token, expires_at FROM sessions WHERE token_hash = ?',
    sha256(token),
  );
  if (!row) return null;
  if (new Date(row.expires_at).getTime() < Date.now()) {
    sql.run('DELETE FROM sessions WHERE id = ?', row.id);
    return null;
  }
  const user = findById(row.user_id);
  if (!user) return null;
  // Rotation d'inactivité : prolonge si la session a plus d'une heure.
  sql.run('UPDATE sessions SET last_used_at = ? WHERE id = ?', new Date().toISOString(), row.id);
  return { sessionId: row.id, userId: row.user_id, csrfToken: row.csrf_token, expiresAt: row.expires_at, user };
}

export function destroySession(sessionId: string): void {
  sql.run('DELETE FROM sessions WHERE id = ?', sessionId);
}

export function destroyUserSessions(userId: string): void {
  sql.run('DELETE FROM sessions WHERE user_id = ?', userId);
}

export function purgeExpiredSessions(): number {
  return sql.run('DELETE FROM sessions WHERE expires_at < ?', new Date().toISOString()).changes;
}

export function createPasswordReset(email: string): { token: string; expiresAt: string } | null {
  const user = findByEmail(email);
  if (!user) return null;
  const token = randomToken(24);
  const expiresAt = new Date(Date.now() + 30 * 60_000).toISOString();
  sql.run(
    'INSERT INTO password_resets (id, user_id, token_hash, created_at, expires_at) VALUES (?, ?, ?, ?, ?)',
    newId('pwr'),
    user.id,
    sha256(token),
    new Date().toISOString(),
    expiresAt,
  );
  audit.log({ actorId: user.id, actorEmail: user.email, action: 'auth.password_reset_requested' });
  // En production, le jeton part par e-mail. Il n'est jamais journalisé.
  return { token, expiresAt };
}

export async function resetPassword(token: string, newPassword: string): Promise<void> {
  const issue = passwordIssue(newPassword);
  if (issue) throw new AuthError('weak_password', issue);
  const row = sql.get<{ id: string; user_id: string; expires_at: string; used_at: string | null }>(
    'SELECT id, user_id, expires_at, used_at FROM password_resets WHERE token_hash = ?',
    sha256(token),
  );
  if (!row || row.used_at || new Date(row.expires_at).getTime() < Date.now()) {
    throw new AuthError('invalid_token', 'This reset link is invalid or has expired.', 400);
  }
  const hash = await hashPassword(newPassword);
  sql.run('UPDATE users SET password_hash = ?, updated_at = ? WHERE id = ?', hash, new Date().toISOString(), row.user_id);
  sql.run('UPDATE password_resets SET used_at = ? WHERE id = ?', new Date().toISOString(), row.id);
  destroyUserSessions(row.user_id);
  audit.log({ actorId: row.user_id, action: 'auth.password_reset' });
}

export function ensureAdminSeed(): void {
  const existing = findByEmail(config.adminEmail);
  if (existing) {
    if (existing.role !== 'admin') {
      sql.run('UPDATE users SET role = ? WHERE id = ?', 'admin', existing.id);
    }
    return;
  }
  void createUser({
    email: config.adminEmail,
    password: config.adminPassword,
    displayName: 'AREV Administrator',
    role: 'admin',
  });
}

export async function ensureDemoUser(): Promise<void> {
  if (!config.seedDemo) return;
  if (findByEmail(config.demoEmail)) return;
  const user = await createUser({
    email: config.demoEmail,
    password: config.demoPassword,
    displayName: 'Demo Explorer',
  });
  // Quelques favoris et un portefeuille de démonstration pour un parcours complet.
  const now = new Date().toISOString();
  for (const assetId of ['bitcoin', 'ethereum', 'solana', 'chainlink']) {
    sql.run('INSERT OR IGNORE INTO watchlist (user_id, asset_id, added_at) VALUES (?, ?, ?)', user.id, assetId, now);
  }
  sql.run(
    'INSERT INTO alerts (id, user_id, asset_id, kind, threshold, active, created_at) VALUES (?, ?, ?, ?, ?, 1, ?)',
    newId('alert'),
    user.id,
    'bitcoin',
    'change_24h_above',
    5,
    now,
  );
  const pfId = newId('pf');
  sql.run(
    'INSERT INTO portfolios (id, user_id, name, currency, cash, initial_cash, fee_bps, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
    pfId,
    user.id,
    'Demo portfolio',
    'USD',
    90_000,
    100_000,
    10,
    now,
  );
  sql.run(
    'INSERT INTO positions (portfolio_id, asset_id, quantity, avg_cost) VALUES (?, ?, ?, ?)',
    pfId,
    'bitcoin',
    0.05,
    62_000,
  );
}
