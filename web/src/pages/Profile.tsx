/**
 * AREV — profil : identité, activité, favoris, alertes et portefeuilles.
 */
import { Link, useNavigate } from 'react-router-dom';
import { Bell, LogOut, Settings, Star, Ticket, Wallet } from 'lucide-react';
import { formatDate, formatRelative } from '@arev/shared';
import { useAuth, usePrefs, useToast, useWatchlist } from '../providers/app';
import { useAlerts, useCatalog, usePortfolios, useQuery } from '../lib/hooks';
import { api, type Envelope } from '../lib/api';
import { AssetLogo, ChangeText, PriceCell } from '../components/market';
import { Badge, Button, Card, CardHead, EmptyState, ErrorState, Skeleton } from '../components/ui';
import type { SupportTicket } from '@arev/shared';

export default function ProfilePage() {
  const { t, dateLocale } = usePrefs();
  const { user, loading, signOut } = useAuth();
  const { push } = useToast();
  const navigate = useNavigate();
  const { ids, toggle } = useWatchlist();
  const catalog = useCatalog({ pageSize: 250, sort: 'cap' }, 120_000);
  const alerts = useAlerts(Boolean(user));
  const portfolios = usePortfolios(Boolean(user));
  const tickets = useQuery<SupportTicket[]>('tickets', () => api.get<Envelope<SupportTicket[]>>('/api/support/tickets'), {
    enabled: Boolean(user),
    staleMs: 30_000,
  });

  if (loading) return <Skeleton height={200} />;

  if (!user) {
    return (
      <EmptyState
        icon={<Star size={22} />}
        title={t('nav.profile')}
        description={t('auth.signInTitle')}
        action={<Link to="/auth" className="btn btn--primary btn--sm">{t('common.signIn')}</Link>}
      />
    );
  }

  const watch = (catalog.data?.items ?? []).filter((a) => ids.has(a.id));

  return (
    <div>
      <div className="page-head">
        <div>
          <span className="eyebrow">{t('nav.account')}</span>
          <h1 style={{ marginTop: 6 }}>{user.displayName}</h1>
          <p className="page-head__sub">{user.email}</p>
        </div>
        <div className="page-head__actions">
          <Link to="/settings" className="btn btn--secondary btn--sm">
            <Settings size={14} /> {t('nav.settings')}
          </Link>
          <Button
            size="sm"
            variant="ghost"
            icon={<LogOut size={14} />}
            onClick={async () => {
              await signOut();
              push({ kind: 'info', title: t('common.signOut') });
              navigate('/');
            }}
          >
            {t('common.signOut')}
          </Button>
        </div>
      </div>

      <div className="grid grid--kpi" style={{ marginBottom: 16 }}>
        <Card className="kpi">
          <span className="kpi__label">{t('profile.memberSince')}</span>
          <span className="kpi__value" style={{ fontSize: 15 }}>{formatDate(user.createdAt, dateLocale)}</span>
        </Card>
        <Card className="kpi">
          <span className="kpi__label">{t('profile.role')}</span>
          <span className="kpi__value" style={{ fontSize: 15 }}>
            <Badge tone={user.role === 'admin' ? 'accent' : 'neutral'}>{user.role}</Badge>
          </span>
        </Card>
        <Card className="kpi">
          <span className="kpi__label">{t('markets.favorites')}</span>
          <span className="kpi__value">{ids.size}</span>
        </Card>
        <Card className="kpi">
          <span className="kpi__label">{t('radar.myAlerts')}</span>
          <span className="kpi__value">{alerts.data?.length ?? 0}</span>
        </Card>
        <Card className="kpi">
          <span className="kpi__label">{t('portfolio.positions')}</span>
          <span className="kpi__value">{portfolios.data?.length ?? 0}</span>
        </Card>
        <Card className="kpi">
          <span className="kpi__label">{t('support.tickets')}</span>
          <span className="kpi__value">{tickets.data?.length ?? 0}</span>
        </Card>
      </div>

      <div className="grid grid--2">
        <Card>
          <CardHead title={t('profile.watchlist')} icon={<Star size={15} />} action={<Link to="/coins" className="faint" style={{ fontSize: 11.5 }}>{t('nav.coins')}</Link>} />
          {catalog.loading ? (
            <Skeleton height={90} />
          ) : watch.length === 0 ? (
            <EmptyState title={t('markets.favorites')} description={t('markets.addFavorite')} icon={<Star size={20} />} />
          ) : (
            <div className="stack" style={{ gap: 2 }}>
              {watch.map((a) => (
                <div key={a.id} className="row" style={{ padding: '6px 0', fontSize: 12.5 }}>
                  <AssetLogo asset={a} size="sm" />
                  <Link to={`/coins/${a.id}`} style={{ fontWeight: 500 }}>{a.symbol}</Link>
                  <span className="faint truncate" style={{ fontSize: 11, maxWidth: 120 }}>{a.name}</span>
                  <span className="spacer" />
                  <PriceCell value={a.quote?.price} />
                  <span style={{ minWidth: 60, textAlign: 'right' }}>
                    <ChangeText value={a.quote?.change24h} digits={1} />
                  </span>
                  <Button size="sm" variant="ghost" onClick={() => void toggle(a.id)} aria-label={t('common.remove')}>
                    ×
                  </Button>
                </div>
              ))}
            </div>
          )}
        </Card>

        <div className="stack">
          <Card>
            <CardHead title={t('radar.myAlerts')} icon={<Bell size={15} />} action={<Link to="/radar" className="faint" style={{ fontSize: 11.5 }}>{t('nav.radar')}</Link>} />
            {(alerts.data ?? []).length === 0 ? (
              <EmptyState title={t('radar.noAlerts')} />
            ) : (
              <div className="stack" style={{ gap: 6 }}>
                {(alerts.data ?? []).slice(0, 6).map((a) => (
                  <div key={a.id} className="row" style={{ fontSize: 12 }}>
                    <Badge tone="accent">{a.kind.replace(/_/g, ' ')}</Badge>
                    <span className="mono">{a.assetId ?? '—'}</span>
                    <span className="spacer" />
                    <span className="mono faint">{a.threshold}</span>
                  </div>
                ))}
              </div>
            )}
          </Card>
          <Card>
            <CardHead title={t('portfolio.title')} icon={<Wallet size={15} />} action={<Link to="/portfolio" className="faint" style={{ fontSize: 11.5 }}>{t('common.viewMore')}</Link>} />
            {(portfolios.data ?? []).length === 0 ? (
              <EmptyState title={t('portfolio.noPositions')} />
            ) : (
              <div className="stack" style={{ gap: 5 }}>
                {(portfolios.data ?? []).map((p) => (
                  <div key={p.id} className="row" style={{ fontSize: 12 }}>
                    <span>{p.name}</span>
                    <span className="spacer" />
                    <Badge tone="demo">{t('common.simulationMode')}</Badge>
                  </div>
                ))}
              </div>
            )}
          </Card>
          <Card>
            <CardHead title={t('support.tickets')} icon={<Ticket size={15} />} action={<Link to="/support" className="faint" style={{ fontSize: 11.5 }}>{t('nav.support')}</Link>} />
            {tickets.error && !tickets.data ? (
              <ErrorState message={tickets.error.message} onRetry={tickets.refetch} />
            ) : (tickets.data ?? []).length === 0 ? (
              <EmptyState title={t('support.noTickets')} />
            ) : (
              <div className="stack" style={{ gap: 5 }}>
                {(tickets.data ?? []).slice(0, 5).map((tk) => (
                  <div key={tk.id} className="row" style={{ fontSize: 12 }}>
                    <span className="truncate" style={{ flex: 1 }}>{tk.subject}</span>
                    <Badge tone={tk.status === 'open' ? 'accent' : 'neutral'}>{tk.status}</Badge>
                    <span className="faint" style={{ fontSize: 10.5 }}>{formatRelative(tk.updatedAt, dateLocale)}</span>
                  </div>
                ))}
              </div>
            )}
          </Card>
        </div>
      </div>
    </div>
  );
}
