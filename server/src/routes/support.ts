import { Router } from 'express';
import { z } from 'zod';
import { audit, sql } from '../db/index.js';
import { HttpError, requireAuth, validate } from '../middleware.js';
import { newId } from '../security/crypto.js';
import { describeProviderHealth } from '../services/health.js';

export const supportRouter = Router();

interface TicketRow {
  id: string;
  user_id: string;
  subject: string;
  category: string;
  status: string;
  priority: string;
  created_at: string;
  updated_at: string;
}

interface MessageRow {
  id: string;
  ticket_id: string;
  author_id: string;
  author_role: string;
  body: string;
  created_at: string;
}

function loadTicket(id: string, userId: string, isStaff: boolean): { ticket: TicketRow; messages: MessageRow[] } | null {
  const ticket = isStaff
    ? sql.get<TicketRow>('SELECT * FROM tickets WHERE id = ?', id)
    : sql.get<TicketRow>('SELECT * FROM tickets WHERE id = ? AND user_id = ?', id, userId);
  if (!ticket) return null;
  const messages = sql.all<MessageRow>('SELECT * FROM ticket_messages WHERE ticket_id = ? ORDER BY created_at ASC', id);
  return { ticket, messages };
}

function serialize(t: TicketRow, messages: MessageRow[]) {
  return {
    id: t.id,
    userId: t.user_id,
    subject: t.subject,
    category: t.category,
    status: t.status,
    priority: t.priority,
    createdAt: t.created_at,
    updatedAt: t.updated_at,
    messages: messages.map((m) => ({
      id: m.id,
      ticketId: m.ticket_id,
      authorId: m.author_id,
      authorRole: m.author_role,
      body: m.body,
      createdAt: m.created_at,
    })),
  };
}

const TICKET_CATEGORIES = ['account', 'data', 'bug', 'security', 'billing', 'other'] as const;

supportRouter.get('/faq', (_req, res) => {
  res.json({ data: FAQ });
});

supportRouter.get('/status', (_req, res) => {
  res.json({ data: describeProviderHealth() });
});

supportRouter.use(requireAuth);

supportRouter.get('/tickets', (req, res) => {
  const rows = sql.all<TicketRow>('SELECT * FROM tickets WHERE user_id = ? ORDER BY updated_at DESC', req.session!.userId);
  res.json({
    data: rows.map((t) => serialize(t, sql.all<MessageRow>('SELECT * FROM ticket_messages WHERE ticket_id = ? ORDER BY created_at', t.id))),
  });
});

supportRouter.post(
  '/tickets',
  validate(
    z.object({
      subject: z.string().min(3).max(140),
      category: z.enum(TICKET_CATEGORIES),
      message: z.string().min(10).max(4000),
      priority: z.enum(['low', 'normal', 'high']).optional(),
    }),
  ),
  (req, res) => {
    const body = req.body as { subject: string; category: string; message: string; priority?: 'low' | 'normal' | 'high' };
    const id = newId('tkt');
    const now = new Date().toISOString();
    sql.transaction(() => {
      sql.run(
        'INSERT INTO tickets (id, user_id, subject, category, status, priority, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
        id,
        req.session!.userId,
        body.subject,
        body.category,
        'open',
        body.priority ?? 'normal',
        now,
        now,
      );
      sql.run(
        'INSERT INTO ticket_messages (id, ticket_id, author_id, author_role, body, created_at) VALUES (?, ?, ?, ?, ?, ?)',
        newId('msg'),
        id,
        req.session!.userId,
        req.session!.user.role,
        body.message,
        now,
      );
    });
    audit.log({ actorId: req.session!.userId, action: 'support.ticket_created', target: id, ip: req.ip });
    res.status(201).json({ data: { id } });
  },
);

supportRouter.get('/tickets/:id', (req, res) => {
  const isStaff = req.session!.user.role === 'admin' || req.session!.user.role === 'moderator';
  const result = loadTicket(req.params.id, req.session!.userId, isStaff);
  if (!result) throw new HttpError(404, 'not_found', 'Ticket not found.');
  res.json({ data: serialize(result.ticket, result.messages) });
});

supportRouter.post('/tickets/:id/messages', validate(z.object({ body: z.string().min(1).max(4000) })), (req, res) => {
  const isStaff = req.session!.user.role === 'admin' || req.session!.user.role === 'moderator';
  const result = loadTicket(req.params.id, req.session!.userId, isStaff);
  if (!result) throw new HttpError(404, 'not_found', 'Ticket not found.');
  if (result.ticket.status === 'closed') throw new HttpError(409, 'ticket_closed', 'This ticket is closed.');
  const now = new Date().toISOString();
  sql.run(
    'INSERT INTO ticket_messages (id, ticket_id, author_id, author_role, body, created_at) VALUES (?, ?, ?, ?, ?, ?)',
    newId('msg'),
    req.params.id,
    req.session!.userId,
    req.session!.user.role,
    (req.body as { body: string }).body,
    now,
  );
  sql.run('UPDATE tickets SET updated_at = ?, status = ? WHERE id = ?', now, isStaff ? 'pending' : 'open', req.params.id);
  res.status(201).json({ data: { ok: true } });
});

export const FAQ: { id: string; question: string; answer: string; category: string }[] = [
  {
    id: 'faq-data-source',
    question: 'Where does AREV data come from?',
    answer:
      'Market data is fetched server-side from CoinGecko, CoinPaprika and GeckoTerminal depending on availability. Every value carries its source and timestamp. When a provider is unreachable, the value is marked as stale or unavailable — it is never replaced by an invented number.',
    category: 'data',
  },
  {
    id: 'faq-demo',
    question: 'What does the DEMO badge mean?',
    answer:
      'It means the figure comes from the synthetic demonstration dataset shipped with AREV, because no live provider was reachable. Demo data is deterministic and useful for exploring the interface, but it is not market data.',
    category: 'data',
  },
  {
    id: 'faq-trading',
    question: 'Can I buy or sell crypto on AREV?',
    answer:
      'No. AREV is strictly an information and education platform. There are no deposits, withdrawals, orders, custody or transfers. The Portfolio Lab is a simulation with virtual money only.',
    category: 'account',
  },
  {
    id: 'faq-advice',
    question: 'Does AREV give investment advice?',
    answer:
      'Never. Radar signals, Intelligence analyses and Crypto DNA pages are informational. They describe observed data and method; they do not recommend buying or selling.',
    category: 'account',
  },
  {
    id: 'faq-whale',
    question: 'Why do you not name whale wallets?',
    answer:
      'A blockchain address is not an identity. AREV only states what is publicly verifiable. We never infer or speculate about who owns a wallet.',
    category: 'data',
  },
  {
    id: 'faq-security',
    question: 'How are my credentials protected?',
    answer:
      'Passwords are hashed with scrypt and a per-user salt. Sessions use a random 256-bit token in an HttpOnly cookie; only its SHA-256 hash is stored. Every mutating request requires a CSRF token.',
    category: 'security',
  },
  {
    id: 'faq-delete',
    question: 'Can I delete my account and data?',
    answer:
      'Yes. Settings → Your data lets you export everything we store as JSON, or delete the account permanently. Deletion cascades to watchlist, alerts, portfolios and tickets.',
    category: 'account',
  },
  {
    id: 'faq-bug',
    question: 'How do I report a bug?',
    answer:
      'Open Support → New request and choose the "bug" category. Include what you expected, what happened, and the page path. Every ticket keeps a full message history.',
    category: 'bug',
  },
  {
    id: 'faq-scam',
    question: 'Does Scam Signals certify that a token is safe?',
    answer:
      'No. Scam Signals reports observable public indicators and states the limits of each check. Absence of warnings is not a guarantee of safety.',
    category: 'data',
  },
];
