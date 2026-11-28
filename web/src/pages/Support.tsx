/**
 * AREV — centre de support : FAQ, recherche, tickets avec historique,
 * signalement de bug et centre de sécurité.
 */
import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { ChevronDown, LifeBuoy, MessageSquarePlus, Search, ShieldCheck, Ticket } from 'lucide-react';
import { formatDateTime } from '@arev/shared';
import { useApiError, useAuth, usePrefs, useToast } from '../providers/app';
import { useQuery } from '../lib/hooks';
import { api, type Envelope } from '../lib/api';
import {
  Alert,
  Badge,
  Button,
  Card,
  CardHead,
  EmptyState,
  Field,
  Input,
  ProvenanceTag,
  Segmented,
  Select,
  Skeleton,
  Tabs,
  Textarea,
} from '../components/ui';
import type { SupportTicket } from '@arev/shared';

type Tab = 'faq' | 'tickets' | 'security';

const CATEGORIES = [
  { id: 'account', label: 'Account' },
  { id: 'data', label: 'Data & sources' },
  { id: 'bug', label: 'Bug report' },
  { id: 'security', label: 'Security' },
  { id: 'other', label: 'Other' },
];

export default function SupportPage() {
  const { t, dateLocale } = usePrefs();
  const { user } = useAuth();
  const [tab, setTab] = useState<Tab>('faq');

  return (
    <div>
      <div className="page-head">
        <div>
          <span className="eyebrow">{t('nav.explore')}</span>
          <h1 style={{ marginTop: 6 }}>{t('support.title')}</h1>
          <p className="page-head__sub">{t('support.subtitle')}</p>
        </div>
      </div>
      <Tabs<Tab>
        ariaLabel="Support sections"
        value={tab}
        onChange={setTab}
        tabs={[
          { id: 'faq', label: t('support.faq') },
          { id: 'tickets', label: t('support.tickets') },
          { id: 'security', label: t('support.security') },
        ]}
      />
      {tab === 'faq' ? <Faq /> : null}
      {tab === 'tickets' ? (user ? <Tickets dateLocale={dateLocale} /> : <SignInPrompt />) : null}
      {tab === 'security' ? <SecurityCenter /> : null}
    </div>
  );
}

function SignInPrompt() {
  const { t } = usePrefs();
  return (
    <EmptyState
      icon={<Ticket size={22} />}
      title={t('support.tickets')}
      description="Sign in to open a request and follow its full message history."
      action={<Link to="/auth" className="btn btn--primary btn--sm">{t('common.signIn')}</Link>}
    />
  );
}

function Faq() {
  const { t } = usePrefs();
  const faq = useQuery<{ id: string; question: string; answer: string; category: string }[]>(
    'faq',
    () => api.get<Envelope<{ id: string; question: string; answer: string; category: string }[]>>('/api/support/faq'),
    { staleMs: 600_000 },
  );
  const [q, setQ] = useState('');
  const [open, setOpen] = useState<string | null>(null);
  const items = useMemo(() => {
    const list = faq.data ?? [];
    if (!q.trim()) return list;
    const needle = q.toLowerCase();
    return list.filter((f) => f.question.toLowerCase().includes(needle) || f.answer.toLowerCase().includes(needle));
  }, [faq.data, q]);

  return (
    <div>
      <div className="searchbox" style={{ maxWidth: 400, marginBottom: 14 }}>
        <Search size={15} />
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder={t('common.search')} aria-label={t('common.search')} />
      </div>
      {faq.loading ? (
        <Skeleton height={160} />
      ) : items.length === 0 ? (
        <EmptyState icon={<LifeBuoy size={22} />} title={t('common.noResults')} />
      ) : (
        <div className="stack" style={{ gap: 8 }}>
          {items.map((f) => (
            <Card key={f.id} style={{ padding: 0 }}>
              <button
                onClick={() => setOpen(open === f.id ? null : f.id)}
                aria-expanded={open === f.id}
                style={{ display: 'flex', width: '100%', alignItems: 'center', gap: 10, padding: '13px 15px', textAlign: 'left' }}
              >
                <span style={{ flex: 1, fontSize: 13, fontWeight: 500 }}>{f.question}</span>
                <Badge tone="neutral">{f.category}</Badge>
                <ChevronDown size={15} style={{ transform: open === f.id ? 'rotate(180deg)' : 'none', transition: 'transform 200ms', color: 'var(--text-faint)' }} />
              </button>
              {open === f.id ? (
                <div className="anim-fade" style={{ padding: '0 15px 14px', fontSize: 12.5, color: 'var(--text-dim)', lineHeight: 1.7 }}>
                  {f.answer}
                </div>
              ) : null}
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}

function Tickets({ dateLocale }: { dateLocale: string }) {
  const { t } = usePrefs();
  const { push } = useToast();
  const onError = useApiError();
  const tickets = useQuery<SupportTicket[]>('tickets', () => api.get<Envelope<SupportTicket[]>>('/api/support/tickets'), {
    staleMs: 10_000,
  });
  const [creating, setCreating] = useState(false);
  const [subject, setSubject] = useState('');
  const [category, setCategory] = useState('support');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const [openTicket, setOpenTicket] = useState<string | null>(null);
  const [reply, setReply] = useState('');

  const submit = async () => {
    setBusy(true);
    try {
      await api.post('/api/support/tickets', {
        subject,
        category: category === 'support' ? 'other' : category,
        message,
      });
      push({ kind: 'success', title: t('support.newTicket'), message: subject });
      setCreating(false);
      setSubject('');
      setMessage('');
      tickets.refetch();
    } catch (err) {
      onError(err);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="grid grid--2">
      <Card>
        <CardHead
          title={t('support.tickets')}
          icon={<Ticket size={15} />}
          action={
            <Button size="sm" variant="primary" icon={<MessageSquarePlus size={13} />} onClick={() => setCreating((v) => !v)}>
              {t('support.newTicket')}
            </Button>
          }
        />
        {creating ? (
          <div className="stack" style={{ gap: 10, marginBottom: 14, paddingBottom: 14, borderBottom: '1px solid var(--line-soft)' }}>
            <Field label={t('support.subject')}>
              <Input value={subject} onChange={(e) => setSubject(e.target.value)} maxLength={140} />
            </Field>
            <Field label={t('support.category')}>
              <Select value={category} onChange={(e) => setCategory(e.target.value)}>
                {CATEGORIES.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.label}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label={t('support.message')}>
              <Textarea value={message} onChange={(e) => setMessage(e.target.value)} rows={4} maxLength={4000} />
            </Field>
            <Button size="sm" variant="primary" loading={busy} onClick={submit} disabled={subject.length < 3 || message.length < 10}>
              {t('common.submit')}
            </Button>
          </div>
        ) : null}

        {tickets.loading ? (
          <Skeleton height={120} />
        ) : (tickets.data ?? []).length === 0 ? (
          <EmptyState icon={<Ticket size={20} />} title={t('support.noTickets')} />
        ) : (
          <div className="stack" style={{ gap: 6 }}>
            {(tickets.data ?? []).map((tk) => (
              <div key={tk.id}>
                <button
                  className="row"
                  style={{ width: '100%', textAlign: 'left', padding: '9px 6px', gap: 8, borderRadius: 8, background: openTicket === tk.id ? 'var(--surface-2)' : 'transparent' }}
                  onClick={() => setOpenTicket(openTicket === tk.id ? null : tk.id)}
                >
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ fontSize: 12.5, fontWeight: 500 }}>{tk.subject}</div>
                    <div className="faint" style={{ fontSize: 10.5 }}>
                      {tk.category} · {formatDateTime(tk.createdAt, dateLocale)}
                    </div>
                  </div>
                  <Badge tone={tk.status === 'open' ? 'accent' : tk.status === 'resolved' ? 'up' : 'neutral'}>{tk.status}</Badge>
                </button>
                {openTicket === tk.id ? (
                  <div className="anim-fade stack" style={{ gap: 8, padding: '4px 6px 12px' }}>
                    {tk.messages.map((m) => (
                      <div key={m.id} style={{ background: 'var(--surface-2)', padding: '8px 10px', borderRadius: 8 }}>
                        <div className="row faint" style={{ fontSize: 10, marginBottom: 3 }}>
                          <span>{m.authorRole}</span>
                          <span>·</span>
                          <span>{formatDateTime(m.createdAt, dateLocale)}</span>
                        </div>
                        <div style={{ fontSize: 12.5, lineHeight: 1.6, whiteSpace: 'pre-wrap' }}>{m.body}</div>
                      </div>
                    ))}
                    <div className="row" style={{ gap: 6 }}>
                      <Input value={reply} onChange={(e) => setReply(e.target.value)} placeholder={t('support.message')} aria-label={t('support.message')} />
                      <Button
                        size="sm"
                        variant="secondary"
                        disabled={reply.trim().length < 1}
                        onClick={async () => {
                          try {
                            await api.post(`/api/support/tickets/${tk.id}/messages`, { body: reply });
                            setReply('');
                            tickets.refetch();
                          } catch (err) {
                            onError(err);
                          }
                        }}
                      >
                        {t('common.submit')}
                      </Button>
                    </div>
                  </div>
                ) : null}
              </div>
            ))}
          </div>
        )}
      </Card>
      <Card>
        <CardHead title={t('support.reportBug')} sub="Include page path, expected and actual behaviour." />
        <div className="stack" style={{ gap: 8, fontSize: 12, color: 'var(--text-dim)', lineHeight: 1.7 }}>
          <p>Open a request with the category « Bug report ». Useful details:</p>
          <ul style={{ paddingLeft: 16, listStyle: 'disc' }}>
            <li>the URL path where it happened;</li>
            <li>what you expected vs. what you saw;</li>
            <li>your browser and device;</li>
            <li>whether it reproduces after a reload.</li>
          </ul>
          <Alert tone="info">
            Never include a private key, seed phrase or password in a support message. AREV will never ask for them.
          </Alert>
        </div>
      </Card>
    </div>
  );
}

function SecurityCenter() {
  const { t } = usePrefs();
  const status = useQuery<{ providers: { id: string; label: string; reachable: boolean; lastSuccessAt: string | null }[]; mode: string }>(
    'status',
    () => api.get<Envelope<{ providers: { id: string; label: string; reachable: boolean; lastSuccessAt: string | null }[]; mode: string }>>('/api/support/status'),
    { staleMs: 60_000 },
  );
  return (
    <div className="grid grid--2">
      <Card>
        <CardHead title={t('support.security')} icon={<ShieldCheck size={15} />} />
        <ul className="stack" style={{ gap: 9, fontSize: 12.5, color: 'var(--text-dim)', lineHeight: 1.65 }}>
          <li>· Mots de passe hachés avec scrypt et sel unique — jamais stockés en clair.</li>
          <li>· Sessions : jeton aléatoire 256 bits, cookie HttpOnly, hash SHA-256 en base.</li>
          <li>· Jeton CSRF obligatoire sur chaque mutation.</li>
          <li>· Limitation de débit et verrouillage progressif des tentatives de connexion.</li>
          <li>· Contrôle d’origine sur les requêtes mutantes.</li>
          <li>· Rôles séparés (user / moderator / admin) vérifiés côté serveur.</li>
          <li>· Journal d’audit des actions sensibles.</li>
          <li>· AREV ne demande jamais de clé privée ni de phrase de récupération.</li>
        </ul>
      </Card>
      <Card>
        <CardHead title={t('admin.services')} sub={status.data?.mode} />
        {status.loading ? (
          <Skeleton height={110} />
        ) : (
          <div className="stack" style={{ gap: 7 }}>
            {(status.data?.providers ?? []).map((p) => (
              <div key={p.id} className="row" style={{ fontSize: 12 }}>
                <span className={`dot ${p.reachable ? 'dot--live' : 'dot--stale'}`} />
                <span>{p.label}</span>
                <span className="spacer" />
                <span className="faint" style={{ fontSize: 10.5 }}>
                  {p.reachable ? 'reachable' : 'unreachable from server'}
                </span>
              </div>
            ))}
          </div>
        )}
        <div className="card__foot">
          <Link to="/status" className="btn btn--ghost btn--sm">{t('footer.status')}</Link>
        </div>
      </Card>
    </div>
  );
}
