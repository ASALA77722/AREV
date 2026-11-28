import { Router } from 'express';
import { z } from 'zod';
import { isLocale, LOCALES } from '@arev/shared';
import { config } from '../config.js';
import { audit, sql } from '../db/index.js';
import { HttpError, rateLimit, requireAuth, serializeCookie, validate } from '../middleware.js';
import {
  authenticate,
  AuthError,
  createPasswordReset,
  createSession,
  createUser,
  destroySession,
  destroyUserSessions,
  findByEmail,
  findById,
  resetPassword,
  toPublicUser,
} from '../services/auth.js';

export const authRouter = Router();

function sessionCookieHeader(token: string): string {
  return serializeCookie(config.cookieName, token, {
    httpOnly: true,
    secure: config.cookieSecure,
    sameSite: 'Lax',
    maxAge: Math.floor(config.sessionTtlMs / 1000),
    path: '/',
  });
}

const registerSchema = z.object({
  email: z.string().email().max(180),
  password: z.string().min(10).max(200),
  displayName: z.string().min(1).max(80),
  locale: z.string().refine((v) => isLocale(v), 'unsupported locale').optional(),
});

authRouter.post('/register', rateLimit('auth'), validate(registerSchema), async (req, res, next) => {
  try {
    const body = req.body as z.infer<typeof registerSchema>;
    const user = await createUser(body);
    const { token, session } = createSession(user, {
      ip: req.ip ?? '',
      userAgent: req.get('user-agent') ?? '',
    });
    res.setHeader('set-cookie', sessionCookieHeader(token));
    res.status(201).json({ data: { user: toPublicUser(user), csrfToken: session.csrfToken } });
  } catch (err) {
    if (err instanceof AuthError) return next(new HttpError(err.status, err.code, err.message));
    next(err);
  }
});

const loginSchema = z.object({
  email: z.string().email().max(180),
  password: z.string().min(1).max(200),
});

authRouter.post('/login', rateLimit('auth'), validate(loginSchema), async (req, res, next) => {
  try {
    const { email, password } = req.body as z.infer<typeof loginSchema>;
    const user = await authenticate(email, password, req.ip ?? 'unknown');
    const { token, session } = createSession(user, {
      ip: req.ip ?? '',
      userAgent: req.get('user-agent') ?? '',
    });
    res.setHeader('set-cookie', sessionCookieHeader(token));
    audit.log({ actorId: user.id, actorEmail: user.email, action: 'auth.login', ip: req.ip });
    res.json({ data: { user: toPublicUser(user), csrfToken: session.csrfToken } });
  } catch (err) {
    if (err instanceof AuthError) return next(new HttpError(err.status, err.code, err.message));
    next(err);
  }
});

authRouter.post('/logout', (req, res) => {
  if (req.session) {
    destroySession(req.session.sessionId);
    audit.log({ actorId: req.session.user.id, action: 'auth.logout', ip: req.ip });
  }
  res.setHeader('set-cookie', serializeCookie(config.cookieName, '', { httpOnly: true, maxAge: 0, path: '/' }));
  res.json({ data: { ok: true } });
});

authRouter.get('/me', (req, res) => {
  if (!req.session) {
    res.json({ data: null });
    return;
  }
  res.json({
    data: {
      user: toPublicUser(req.session.user),
      csrfToken: req.session.csrfToken,
      expiresAt: req.session.expiresAt,
    },
  });
});

const forgotSchema = z.object({ email: z.string().email().max(180) });

authRouter.post('/forgot-password', rateLimit('auth'), validate(forgotSchema), (req, res) => {
  const { email } = req.body as z.infer<typeof forgotSchema>;
  const result = createPasswordReset(email);
  // Réponse identique que le compte existe ou non (anti-énumération).
  res.json({
    data: {
      ok: true,
      // En développement uniquement, le jeton est renvoyé pour permettre le test.
      devToken: !config.isProd && result ? result.token : undefined,
      expiresAt: !config.isProd ? result?.expiresAt : undefined,
    },
  });
});

const resetSchema = z.object({ token: z.string().min(10).max(200), password: z.string().min(10).max(200) });

authRouter.post('/reset-password', rateLimit('auth'), validate(resetSchema), async (req, res, next) => {
  try {
    const { token, password } = req.body as z.infer<typeof resetSchema>;
    await resetPassword(token, password);
    res.json({ data: { ok: true } });
  } catch (err) {
    if (err instanceof AuthError) return next(new HttpError(err.status, err.code, err.message));
    next(err);
  }
});

// ── Profil et préférences ──────────────────────────────────────────────────
export const profileRouter = Router();

profileRouter.patch('/', requireAuth, (req, res, next) => {
  const schema = z.object({
    displayName: z.string().min(1).max(80).optional(),
    locale: z.string().refine((v) => isLocale(v)).optional(),
    theme: z.enum(['dark', 'light']).optional(),
    accent: z
      .string()
      .regex(/^#[0-9a-fA-F]{6}$/, 'Accent must be a hex colour')
      .nullable()
      .optional(),
    currency: z.string().regex(/^[A-Z]{3}$/).optional(),
    reduceMotion: z.boolean().optional(),
    notifyPriceAlerts: z.boolean().optional(),
    notifyWeeklyDigest: z.boolean().optional(),
  });
  try {
    const body = schema.parse(req.body);
    const sets: string[] = [];
    const params: unknown[] = [];
    const map: Record<string, unknown> = {
      displayName: body.displayName,
      locale: body.locale,
      theme: body.theme,
      accent: body.accent,
      currency: body.currency,
      reduce_motion: body.reduceMotion === undefined ? undefined : body.reduceMotion ? 1 : 0,
      notify_price_alerts: body.notifyPriceAlerts === undefined ? undefined : body.notifyPriceAlerts ? 1 : 0,
      notify_weekly_digest: body.notifyWeeklyDigest === undefined ? undefined : body.notifyWeeklyDigest ? 1 : 0,
    };
    const columnByKey: Record<string, string> = {
      displayName: 'display_name',
      locale: 'locale',
      theme: 'theme',
      accent: 'accent',
      currency: 'currency',
      reduce_motion: 'reduce_motion',
      notify_price_alerts: 'notify_price_alerts',
      notify_weekly_digest: 'notify_weekly_digest',
    };
    for (const [key, value] of Object.entries(map)) {
      if (value === undefined) continue;
      sets.push(`${columnByKey[key]} = ?`);
      params.push(value);
    }
    if (sets.length === 0) {
      res.json({ data: toPublicUser(req.session!.user) });
      return;
    }
    sets.push('updated_at = ?');
    params.push(new Date().toISOString(), req.session!.userId);
    sql.run(`UPDATE users SET ${sets.join(', ')} WHERE id = ?`, ...params);
    const updated = findById(req.session!.userId)!;
    res.json({ data: toPublicUser(updated) });
  } catch (err) {
    next(err);
  }
});

profileRouter.get('/preferences', requireAuth, (req, res) => {
  const u = req.session!.user;
  res.json({
    data: {
      locale: u.locale,
      theme: u.theme,
      accent: u.accent,
      currency: u.currency,
      reduceMotion: Boolean(u.reduce_motion),
      notifyPriceAlerts: Boolean(u.notify_price_alerts),
      notifyWeeklyDigest: Boolean(u.notify_weekly_digest),
      availableLocales: LOCALES,
    },
  });
});

profileRouter.get('/export', requireAuth, (req, res) => {
  const userId = req.session!.userId;
  const user = findById(userId)!;
  const payload = {
    exportedAt: new Date().toISOString(),
    note: 'Full export of the data AREV stores for this account. Passwords and session tokens are excluded.',
    account: toPublicUser(user),
    watchlist: sql.all('SELECT asset_id, added_at FROM watchlist WHERE user_id = ?', userId),
    alerts: sql.all('SELECT * FROM alerts WHERE user_id = ?', userId),
    portfolios: sql.all('SELECT * FROM portfolios WHERE user_id = ?', userId),
    transactions: sql.all(
      'SELECT t.* FROM portfolio_transactions t JOIN portfolios p ON p.id = t.portfolio_id WHERE p.user_id = ?',
      userId,
    ),
    tickets: sql.all('SELECT * FROM tickets WHERE user_id = ?', userId),
    ticketMessages: sql.all(
      'SELECT m.* FROM ticket_messages m JOIN tickets t ON t.id = m.ticket_id WHERE t.user_id = ?',
      userId,
    ),
    chartConfigs: sql.all('SELECT * FROM saved_chart_configs WHERE user_id = ?', userId),
  };
  audit.log({ actorId: userId, actorEmail: user.email, action: 'account.export', ip: req.ip });
  res.setHeader('content-disposition', `attachment; filename="arev-export-${userId}.json"`);
  res.setHeader('content-type', 'application/json; charset=utf-8');
  res.send(JSON.stringify(payload, null, 2));
});

profileRouter.delete('/', requireAuth, validate(z.object({ password: z.string().min(1) })), async (req, res, next) => {
  try {
    const { password } = req.body as { password: string };
    const user = findById(req.session!.userId)!;
    const ok = await (await import('../security/crypto.js')).verifyPassword(password, user.password_hash);
    if (!ok) throw new HttpError(403, 'invalid_password', 'Password confirmation failed.');
    if (user.role === 'admin') {
      const admins = sql.get<{ c: number }>("SELECT COUNT(*) as c FROM users WHERE role = 'admin'");
      if ((admins?.c ?? 0) <= 1) {
        throw new HttpError(409, 'last_admin', 'The last administrator account cannot be deleted.');
      }
    }
    destroyUserSessions(user.id);
    sql.run('DELETE FROM users WHERE id = ?', user.id);
    audit.log({ actorId: null, actorEmail: user.email, action: 'account.deleted', target: user.id, ip: req.ip });
    res.setHeader('set-cookie', serializeCookie(config.cookieName, '', { httpOnly: true, maxAge: 0, path: '/' }));
    res.json({ data: { ok: true } });
  } catch (err) {
    next(err);
  }
});

// ── Favoris ────────────────────────────────────────────────────────────────
export const watchlistRouter = Router();

watchlistRouter.get('/', requireAuth, (req, res) => {
  const rows = sql.all<{ asset_id: string; added_at: string }>(
    'SELECT asset_id, added_at FROM watchlist WHERE user_id = ? ORDER BY added_at DESC',
    req.session!.userId,
  );
  res.json({ data: rows.map((r) => ({ assetId: r.asset_id, addedAt: r.added_at })) });
});

watchlistRouter.post('/', requireAuth, validate(z.object({ assetId: z.string().min(1).max(120) })), (req, res) => {
  const { assetId } = req.body as { assetId: string };
  sql.run(
    'INSERT OR IGNORE INTO watchlist (user_id, asset_id, added_at) VALUES (?, ?, ?)',
    req.session!.userId,
    assetId,
    new Date().toISOString(),
  );
  res.status(201).json({ data: { assetId, added: true } });
});

watchlistRouter.delete('/:assetId', requireAuth, (req, res) => {
  sql.run('DELETE FROM watchlist WHERE user_id = ? AND asset_id = ?', req.session!.userId, req.params.assetId);
  res.json({ data: { assetId: req.params.assetId, added: false } });
});

// ── Actualités favorites ───────────────────────────────────────────────────
export const newsFavRouter = Router();

newsFavRouter.get('/', requireAuth, (req, res) => {
  res.json({
    data: sql.all('SELECT news_id, added_at FROM news_favorites WHERE user_id = ?', req.session!.userId),
  });
});

newsFavRouter.post('/', requireAuth, validate(z.object({ newsId: z.string().min(1).max(120) })), (req, res) => {
  sql.run(
    'INSERT OR IGNORE INTO news_favorites (user_id, news_id, added_at) VALUES (?, ?, ?)',
    req.session!.userId,
    (req.body as { newsId: string }).newsId,
    new Date().toISOString(),
  );
  res.status(201).json({ data: { ok: true } });
});

newsFavRouter.delete('/:newsId', requireAuth, (req, res) => {
  sql.run('DELETE FROM news_favorites WHERE user_id = ? AND news_id = ?', req.session!.userId, req.params.newsId);
  res.json({ data: { ok: true } });
});

// ── Configurations de graphiques ───────────────────────────────────────────
export const chartConfigRouter = Router();

chartConfigRouter.get('/', requireAuth, (req, res) => {
  res.json({
    data: sql.all('SELECT id, name, payload, created_at FROM saved_chart_configs WHERE user_id = ? ORDER BY created_at DESC', req.session!.userId),
  });
});

chartConfigRouter.post(
  '/',
  requireAuth,
  validate(z.object({ name: z.string().min(1).max(60), payload: z.record(z.unknown()) })),
  (req, res) => {
    const { name, payload } = req.body as { name: string; payload: Record<string, unknown> };
    const id = `cfg_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
    sql.run(
      'INSERT INTO saved_chart_configs (id, user_id, name, payload, created_at) VALUES (?, ?, ?, ?, ?)',
      id,
      req.session!.userId,
      name,
      JSON.stringify(payload),
      new Date().toISOString(),
    );
    res.status(201).json({ data: { id, name } });
  },
);

chartConfigRouter.delete('/:id', requireAuth, (req, res) => {
  sql.run('DELETE FROM saved_chart_configs WHERE id = ? AND user_id = ?', req.params.id, req.session!.userId);
  res.json({ data: { ok: true } });
});

export { findByEmail };
