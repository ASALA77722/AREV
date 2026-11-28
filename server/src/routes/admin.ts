import { Router } from 'express';
import { z } from 'zod';
import { audit, sql } from '../db/index.js';
import { HttpError, requireRole, validate } from '../middleware.js';
import { destroyUserSessions } from '../services/auth.js';
import { describeProviderHealth } from '../services/health.js';

export const adminRouter = Router();
adminRouter.use(requireRole('admin'));

adminRouter.get('/stats', (_req, res) => {
  const users = sql.get<{ c: number }>('SELECT COUNT(*) as c FROM users')?.c ?? 0;
  const admins = sql.get<{ c: number }>("SELECT COUNT(*) as c FROM users WHERE role = 'admin'")?.c ?? 0;
  const ticketsOpen = sql.get<{ c: number }>("SELECT COUNT(*) as c FROM tickets WHERE status IN ('open','pending')")?.c ?? 0;
  const portfolios = sql.get<{ c: number }>('SELECT COUNT(*) as c FROM portfolios')?.c ?? 0;
  const alerts = sql.get<{ c: number }>('SELECT COUNT(*) as c FROM alerts WHERE active = 1')?.c ?? 0;
  const watch = sql.get<{ c: number }>('SELECT COUNT(*) as c FROM watchlist')?.c ?? 0;
  const tx = sql.get<{ c: number }>('SELECT COUNT(*) as c FROM portfolio_transactions')?.c ?? 0;
  res.json({
    data: { users, admins, ticketsOpen, portfolios, alerts, watchlistEntries: watch, simulatedTrades: tx },
  });
});

adminRouter.get('/users', (req, res) => {
  const q = (req.query.q as string | undefined)?.toLowerCase();
  const limit = Math.min(200, Number(req.query.limit ?? 50) || 50);
  const rows = sql.all<{
    id: string;
    email: string;
    display_name: string;
    role: string;
    created_at: string;
    last_seen_at: string | null;
  }>(
    q
      ? 'SELECT id, email, display_name, role, created_at, last_seen_at FROM users WHERE lower(email) LIKE ? OR lower(display_name) LIKE ? ORDER BY created_at DESC LIMIT ?'
      : 'SELECT id, email, display_name, role, created_at, last_seen_at FROM users ORDER BY created_at DESC LIMIT ?',
    ...(q ? [`%${q}%`, `%${q}%`, limit] : [limit]),
  );
  res.json({
    data: rows.map((r) => ({
      id: r.id,
      email: r.email,
      displayName: r.display_name,
      role: r.role,
      createdAt: r.created_at,
      lastSeenAt: r.last_seen_at,
    })),
  });
});

adminRouter.patch('/users/:id/role', validate(z.object({ role: z.enum(['user', 'moderator', 'admin']) })), (req, res) => {
  const { role } = req.body as { role: string };
  const target = sql.get<{ id: string; role: string; email: string }>('SELECT id, role, email FROM users WHERE id = ?', req.params.id);
  if (!target) throw new HttpError(404, 'not_found', 'User not found.');
  if (target.role === 'admin' && role !== 'admin') {
    const admins = sql.get<{ c: number }>("SELECT COUNT(*) as c FROM users WHERE role = 'admin'")?.c ?? 0;
    if (admins <= 1) throw new HttpError(409, 'last_admin', 'Cannot demote the last administrator.');
  }
  sql.run('UPDATE users SET role = ?, updated_at = ? WHERE id = ?', role, new Date().toISOString(), target.id);
  // Un changement de rôle révoque les sessions existantes : l'ancien privilège
  // ne doit pas survivre à la révocation.
  destroyUserSessions(target.id);
  audit.log({
    actorId: req.session!.userId,
    actorEmail: req.session!.user.email,
    action: 'admin.user_role_changed',
    target: target.email,
    meta: { from: target.role, to: role },
    ip: req.ip,
  });
  res.json({ data: { ok: true } });
});

adminRouter.get('/audit', (req, res) => {
  const limit = Math.min(500, Number(req.query.limit ?? 100) || 100);
  const rows = sql.all<{
    id: string;
    actor_id: string | null;
    actor_email: string | null;
    action: string;
    target: string | null;
    meta: string | null;
    ip: string | null;
    at: string;
  }>('SELECT * FROM audit_log ORDER BY at DESC LIMIT ?', limit);
  res.json({
    data: rows.map((r) => ({
      id: r.id,
      actorId: r.actor_id,
      actorEmail: r.actor_email,
      action: r.action,
      target: r.target,
      meta: r.meta ? safeJson(r.meta) : null,
      ip: r.ip,
      at: r.at,
    })),
  });
});

function safeJson(s: string): unknown {
  try {
    return JSON.parse(s);
  } catch {
    return s;
  }
}

adminRouter.get('/tickets', (req, res) => {
  const status = req.query.status as string | undefined;
  const rows = sql.all<{
    id: string;
    user_id: string;
    subject: string;
    category: string;
    status: string;
    priority: string;
    created_at: string;
    updated_at: string;
    email: string | null;
  }>(
    `SELECT t.*, u.email FROM tickets t LEFT JOIN users u ON u.id = t.user_id
     ${status ? 'WHERE t.status = ?' : ''} ORDER BY
     CASE t.priority WHEN 'high' THEN 0 WHEN 'normal' THEN 1 ELSE 2 END, t.updated_at DESC LIMIT 200`,
    ...(status ? [status] : []),
  );
  res.json({
    data: rows.map((r) => ({
      id: r.id,
      userId: r.user_id,
      userEmail: r.email,
      subject: r.subject,
      category: r.category,
      status: r.status,
      priority: r.priority,
      createdAt: r.created_at,
      updatedAt: r.updated_at,
    })),
  });
});

adminRouter.patch(
  '/tickets/:id',
  validate(z.object({ status: z.enum(['open', 'pending', 'resolved', 'closed']).optional(), priority: z.enum(['low', 'normal', 'high']).optional() })),
  (req, res) => {
    const body = req.body as { status?: string; priority?: string };
    const ticket = sql.get<{ id: string }>('SELECT id FROM tickets WHERE id = ?', req.params.id);
    if (!ticket) throw new HttpError(404, 'not_found', 'Ticket not found.');
    if (body.status) sql.run('UPDATE tickets SET status = ?, updated_at = ? WHERE id = ?', body.status, new Date().toISOString(), ticket.id);
    if (body.priority) sql.run('UPDATE tickets SET priority = ?, updated_at = ? WHERE id = ?', body.priority, new Date().toISOString(), ticket.id);
    audit.log({
      actorId: req.session!.userId,
      actorEmail: req.session!.user.email,
      action: 'admin.ticket_updated',
      target: ticket.id,
      meta: body,
      ip: req.ip,
    });
    res.json({ data: { ok: true } });
  },
);

adminRouter.get('/services', (_req, res) => {
  res.json({ data: describeProviderHealth() });
});

adminRouter.get('/settings', (_req, res) => {
  const rows = sql.all<{ key: string; value: string; updated_at: string }>('SELECT * FROM service_settings');
  res.json({ data: rows });
});

adminRouter.put('/settings', validate(z.object({ key: z.string().min(1).max(80), value: z.string().max(2000) })), (req, res) => {
  const { key, value } = req.body as { key: string; value: string };
  sql.run(
    `INSERT INTO service_settings (key, value, updated_at) VALUES (?, ?, ?)
     ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at`,
    key,
    value,
    new Date().toISOString(),
  );
  audit.log({ actorId: req.session!.userId, action: 'admin.setting_changed', target: key, ip: req.ip });
  res.json({ data: { ok: true } });
});

/** Vérification manuelle de la qualité des données : signale les actifs sans prix. */
adminRouter.get('/data-quality', async (_req, res, next) => {
  try {
    const { getCatalog } = await import('../services/market.js');
    const catalog = await getCatalog({ maxPages: 2 });
    const withoutPrice = catalog.assets.filter((a) => a.quote?.price == null);
    const insufficient = catalog.assets.filter((a) => a.verification === 'insufficient');
    res.json({
      data: {
        total: catalog.assets.length,
        withoutPrice: withoutPrice.map((a) => ({ id: a.id, symbol: a.symbol })),
        insufficient: insufficient.map((a) => ({ id: a.id, symbol: a.symbol })),
        provenance: catalog.provenance,
        demo: catalog.demo,
      },
    });
  } catch (e) {
    next(e);
  }
});
