/**
 * AREV — espace administrateur (rôle admin vérifié côté serveur).
 * Les actions sensibles sont journalisées. Un changement de rôle révoque les
 * sessions de l'utilisateur ciblé.
 */
import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Activity,
  BarChart3,
  ClipboardList,
  Search,
  ShieldCheck,
  Ticket,
  Users,
} from 'lucide-react';
import { formatDateTime, formatRelative } from '@arev/shared';
import { useApiError, useAuth, usePrefs, useToast } from '../providers/app';
import { invalidate, useCatalog, useQuery } from '../lib/hooks';
import { api, type Envelope } from '../lib/api';
import { Alert, Badge, Button, Card, CardHead, EmptyState, Input, ProvenanceTag, Select, Skeleton } from '../components/ui';

interface AdminUser {
  id: string;
  email: string;
  displayName: string;
  role: 'user' | 'moderator' | 'admin';
  createdAt: string;
  lastSeenAt: string | null;
}
interface AuditRow {
  id: string;
  actorEmail: string | null;
  action: string;
  target: string | null;
  meta: unknown;
  ip: string | null;
  at: string;
}
interface AdminTicket {
  id: string;
  userEmail: string | null;
  subject: string;
  category: string;
  status: 'open' | 'pending' | 'resolved' | 'closed';
  priority: 'low' | 'normal' | 'high';
  updatedAt: string;
}
interface Stats {
  users: number;
  admins: number;
  ticketsOpen: number;
  portfolios: number;
  alerts: number;
  watchlistEntries: number;
  simulatedTrades: number;
}

export default function AdminPage() {
  const { t, dateLocale } = usePrefs();
  const { user, loading } = useAuth();
  const onError = useApiError();
  const { push } = useToast();
  const [userQuery, setUserQuery] = useState('');
  const [ticketFilter, setTicketFilter] = useState('');

  const isAdmin = user?.role === 'admin';

  const stats = useQuery<Stats>('admin:stats', () => api.get<Envelope<Stats>>('/api/admin/stats'), {
    enabled: isAdmin,
    staleMs: 20_000,
  });
  const users = useQuery<AdminUser[]>(
    `admin:users:${userQuery}`,
    () => api.get<Envelope<AdminUser[]>>(`/api/admin/users?q=${encodeURIComponent(userQuery)}`),
    { enabled: isAdmin, staleMs: 15_000 },
  );
  const audit = useQuery<AuditRow[]>('admin:audit', () => api.get<Envelope<AuditRow[]>>('/api/admin/audit?limit=80'), {
    enabled: isAdmin,
    staleMs: 20_000,
  });
  const tickets = useQuery<AdminTicket[]>(
    `admin:tickets:${ticketFilter}`,
    () => api.get<Envelope<AdminTicket[]>>(`/api/admin/tickets${ticketFilter ? `?status=${ticketFilter}` : ''}`),
    { enabled: isAdmin, staleMs: 15_000 },
  );
  const services = useQuery<{ mode: string; providers: { id: string; label: string; reachable: boolean; lastSuccessAt: string | null; lastError: string | null }[] }>(
    'admin:services',
    () => api.get<Envelope<{ mode: string; providers: { id: string; label: string; reachable: boolean; lastSuccessAt: string | null; lastError: string | null }[] }>>('/api/admin/services'),
    { enabled: isAdmin, staleMs: 30_000 },
  );
  const catalog = useCatalog({ pageSize: 5 }, 120_000);

  if (loading) return <Skeleton height={200} />;
  if (!isAdmin) {
    return (
      <EmptyState
        icon={<ShieldCheck size={24} />}
        title={t('admin.forbidden')}
        description="This area requires an administrator role. All access attempts are recorded in the audit log."
        action={user ? <Link to="/" className="btn btn--secondary btn--sm">{t('error.goHome')}</Link> : <Link to="/auth" className="btn btn--primary btn--sm">{t('common.signIn')}</Link>}
      />
    );
  }

  return (
    <div>
      <div className="page-head">
        <div>
          <span className="eyebrow">{t('nav.account')}</span>
          <h1 style={{ marginTop: 6 }}>{t('admin.title')}</h1>
          <p className="page-head__sub">Users, support, services, audit trail and data quality.</p>
        </div>
        <div className="page-head__actions">
          <ProvenanceTag provenance={catalog.provenance} demo={catalog.demo} />
        </div>
      </div>

      <div className="grid grid--kpi" style={{ marginBottom: 16 }}>
        {[
          [t('admin.users'), stats.data?.users],
          [t('admin.stats'), stats.data?.simulatedTrades],
          [t('admin.tickets'), stats.data?.ticketsOpen],
          [t('portfolio.title'), stats.data?.portfolios],
          [t('radar.myAlerts'), stats.data?.alerts],
          [t('markets.favorites'), stats.data?.watchlistEntries],
        ].map(([label, value]) => (
          <Card key={String(label)} className="kpi">
            <span className="kpi__label">{label}</span>
            <span className="kpi__value">{value ?? '—'}</span>
          </Card>
        ))}
      </div>

      <div className="grid grid--2">
        <Card>
          <CardHead
            title={t('admin.users')}
            icon={<Users size={15} />}
            action={
              <div className="searchbox" style={{ width: 190 }}>
                <Search size={13} />
                <input value={userQuery} onChange={(e) => setUserQuery(e.target.value)} placeholder={t('common.search')} aria-label={t('common.search')} style={{ height: 30, fontSize: 12 }} />
              </div>
            }
          />
          {users.loading ? (
            <Skeleton height={120} />
          ) : (
            <div className="table-wrap" style={{ border: 'none' }}>
              <table className="table" style={{ minWidth: 520 }}>
                <thead>
                  <tr>
                    <th>{t('admin.users')}</th>
                    <th>{t('admin.role')}</th>
                    <th>{t('admin.lastSeen')}</th>
                  </tr>
                </thead>
                <tbody>
                  {(users.data ?? []).map((u) => (
                    <tr key={u.id}>
                      <td>
                        <div style={{ fontSize: 12 }}>{u.displayName}</div>
                        <div className="faint" style={{ fontSize: 10.5 }}>{u.email}</div>
                      </td>
                      <td>
                        <Select
                          value={u.role}
                          onChange={async (e) => {
                            try {
                              await api.patch(`/api/admin/users/${u.id}/role`, { role: e.target.value });
                              push({ kind: 'success', title: t('admin.role'), message: `${u.email} → ${e.target.value}` });
                              users.refetch();
                            } catch (err) {
                              onError(err);
                            }
                          }}
                          style={{ height: 28, fontSize: 11.5, minWidth: 110 }}
                          aria-label={`${t('admin.role')} ${u.email}`}
                        >
                          <option value="user">user</option>
                          <option value="moderator">moderator</option>
                          <option value="admin">admin</option>
                        </Select>
                      </td>
                      <td className="faint" style={{ fontSize: 10.5 }}>
                        {u.lastSeenAt ? formatRelative(u.lastSeenAt, dateLocale) : '—'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>

        <Card>
          <CardHead
            title={t('admin.tickets')}
            icon={<Ticket size={15} />}
            action={
              <Select value={ticketFilter} onChange={(e) => setTicketFilter(e.target.value)} style={{ height: 30, fontSize: 11.5, minWidth: 120 }} aria-label={t('support.status')}>
                <option value="">{t('common.all')}</option>
                <option value="open">open</option>
                <option value="pending">pending</option>
                <option value="resolved">resolved</option>
                <option value="closed">closed</option>
              </Select>
            }
          />
          {tickets.loading ? (
            <Skeleton height={120} />
          ) : (tickets.data ?? []).length === 0 ? (
            <EmptyState title={t('support.noTickets')} />
          ) : (
            <div className="table-wrap" style={{ border: 'none' }}>
              <table className="table" style={{ minWidth: 520 }}>
                <thead>
                  <tr>
                    <th>{t('support.subject')}</th>
                    <th>{t('support.status')}</th>
                    <th>{t('common.updated')}</th>
                  </tr>
                </thead>
                <tbody>
                  {(tickets.data ?? []).map((tk) => (
                    <tr key={tk.id}>
                      <td>
                        <div style={{ fontSize: 12 }}>{tk.subject}</div>
                        <div className="faint" style={{ fontSize: 10.5 }}>
                          {tk.category} · {tk.userEmail ?? '—'}
                        </div>
                      </td>
                      <td>
                        <Select
                          value={tk.status}
                          onChange={async (e) => {
                            try {
                              await api.patch(`/api/admin/tickets/${tk.id}`, { status: e.target.value });
                              tickets.refetch();
                            } catch (err) {
                              onError(err);
                            }
                          }}
                          style={{ height: 28, fontSize: 11.5 }}
                          aria-label={t('support.status')}
                        >
                          <option value="open">open</option>
                          <option value="pending">pending</option>
                          <option value="resolved">resolved</option>
                          <option value="closed">closed</option>
                        </Select>
                      </td>
                      <td className="faint" style={{ fontSize: 10.5 }}>{formatDateTime(tk.updatedAt, dateLocale)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>

        <Card>
          <CardHead title={t('admin.services')} icon={<Activity size={15} />} sub={services.data?.mode} />
          <div className="stack" style={{ gap: 7 }}>
            {(services.data?.providers ?? []).map((p) => (
              <div key={p.id} className="row" style={{ fontSize: 12 }}>
                <span className={`dot ${p.reachable ? 'dot--live' : 'dot--stale'}`} />
                <span>{p.label}</span>
                <span className="spacer" />
                <span className="faint" style={{ fontSize: 10.5 }}>
                  {p.reachable ? formatRelative(p.lastSuccessAt ?? '', dateLocale) : p.lastError ?? 'never reached'}
                </span>
              </div>
            ))}
          </div>
        </Card>

        <Card>
          <CardHead title={t('admin.audit')} icon={<ClipboardList size={15} />} sub="Sensitive actions are recorded server-side" />
          {audit.loading ? (
            <Skeleton height={140} />
          ) : (
            <div style={{ maxHeight: 300, overflowY: 'auto' }}>
              {(audit.data ?? []).map((row) => (
                <div key={row.id} className="row" style={{ fontSize: 11.5, padding: '5px 0', borderBottom: '1px solid var(--line-soft)' }}>
                  <Badge tone="neutral">{row.action}</Badge>
                  <span className="faint truncate" style={{ flex: 1 }}>
                    {row.actorEmail ?? 'system'} {row.target ? `→ ${row.target}` : ''}
                  </span>
                  <span className="faint" style={{ fontSize: 10 }}>{formatRelative(row.at, dateLocale)}</span>
                </div>
              ))}
            </div>
          )}
        </Card>
      </div>

      <Card style={{ marginTop: 16 }}>
        <CardHead title="Data quality" icon={<BarChart3 size={15} />} sub="Assets without price or with insufficient data" />
        <Button
          size="sm"
          variant="secondary"
          onClick={async () => {
            try {
              const res = await api.get<Envelope<{ total: number; withoutPrice: { id: string; symbol: string }[]; insufficient: { id: string; symbol: string }[]; demo: boolean }>>('/api/admin/data-quality');
              push({
                kind: res.data.withoutPrice.length > 0 ? 'info' : 'success',
                title: `Catalog: ${res.data.total} assets`,
                message: `${res.data.withoutPrice.length} without price · ${res.data.insufficient.length} insufficient${res.data.demo ? ' · DEMO dataset' : ''}`,
              });
            } catch (err) {
              onError(err);
            }
          }}
        >
          Run check
        </Button>
      </Card>
    </div>
  );
}
