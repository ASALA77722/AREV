/**
 * AREV — état des services.
 * Transparence sur la disponibilité réelle des fournisseurs côté serveur.
 */
import { useEffect } from 'react';
import { Activity, RefreshCw, Server } from 'lucide-react';
import { formatRelative } from '@arev/shared';
import { usePrefs } from '../providers/app';
import { useQuery } from '../lib/hooks';
import { api, type Envelope } from '../lib/api';
import { Alert, Badge, Button, Card, CardHead, Skeleton } from '../components/ui';

interface ProviderHealth {
  id: string;
  label: string;
  configured: boolean;
  reachable: boolean;
  lastSuccessAt: string | null;
  lastErrorAt: string | null;
  lastError: string | null;
  latencyMs: number | null;
  docsUrl: string;
}

interface StatusPayload {
  mode: string;
  database: { ok: boolean; engine: string };
  providers: ProviderHealth[];
  cacheEntries: number;
  uptimeSeconds: number;
  serverTime: string;
  disclaimer: string;
}

export default function StatusPage() {
  const { t, dateLocale } = usePrefs();
  const status = useQuery<StatusPayload>('status', () => api.get<Envelope<StatusPayload>>('/api/support/status'), {
    staleMs: 15_000,
  });
  const data = status.data;

  return (
    <div>
      <div className="page-head">
        <div>
          <span className="eyebrow">{t('nav.explore')}</span>
          <h1 style={{ marginTop: 6 }}>{t('footer.status')}</h1>
          <p className="page-head__sub">{t('status.providerDown')}</p>
        </div>
        <div className="page-head__actions">
          <Button size="sm" variant="secondary" icon={<RefreshCw size={14} />} onClick={status.refetch}>
            {t('common.retry')}
          </Button>
        </div>
      </div>

      {status.loading ? (
        <Skeleton height={200} />
      ) : data ? (
        <>
          <div className="grid grid--kpi" style={{ marginBottom: 16 }}>
            <Card className="kpi">
              <span className="kpi__label">{t('status.dataMode')}</span>
              <span className="kpi__value" style={{ fontSize: 15 }}>
                <Badge tone={data.mode === 'live' ? 'up' : data.mode === 'demo' ? 'demo' : 'warn'}>{data.mode}</Badge>
              </span>
            </Card>
            <Card className="kpi">
              <span className="kpi__label">{t('status.database')}</span>
              <span className="kpi__value" style={{ fontSize: 14 }}>
                <Badge tone={data.database.ok ? 'up' : 'down'}>{data.database.ok ? t('status.operational') : t('status.down')}</Badge>
              </span>
              <span className="faint" style={{ fontSize: 10.5 }}>{data.database.engine}</span>
            </Card>
            <Card className="kpi">
              <span className="kpi__label">{t('status.cacheEntries')}</span>
              <span className="kpi__value">{data.cacheEntries}</span>
            </Card>
            <Card className="kpi">
              <span className="kpi__label">{t('status.uptime')}</span>
              <span className="kpi__value">{Math.floor(data.uptimeSeconds / 60)}m</span>
            </Card>
          </div>

          <Card style={{ marginBottom: 16 }}>
            <CardHead title={t('status.providers')} icon={<Activity size={15} />} sub={t('status.providersSub')} />
            <div className="stack" style={{ gap: 0 }}>
              {data.providers.map((p) => (
                <div key={p.id} className="row row--wrap" style={{ padding: '10px 0', borderBottom: '1px solid var(--line-soft)', gap: 10 }}>
                  <span className={`dot ${p.reachable ? 'dot--live' : p.lastError ? 'dot--stale' : 'dot--off'}`} />
                  <span style={{ fontWeight: 500, fontSize: 12.5 }}>{p.label}</span>
                  <Badge tone={p.reachable ? 'up' : 'neutral'}>{p.reachable ? t('status.reachable') : t('status.unreachable')}</Badge>
                  <span className="spacer" />
                  {p.latencyMs != null ? <span className="faint mono" style={{ fontSize: 10.5 }}>{p.latencyMs}ms</span> : null}
                  <span className="faint" style={{ fontSize: 10.5 }}>
                    {p.lastSuccessAt ? `last success ${formatRelative(p.lastSuccessAt, dateLocale)}` : p.lastError ?? t('status.noContactYet')}
                  </span>
                  <a href={p.docsUrl} target="_blank" rel="noopener noreferrer" className="faint" style={{ fontSize: 10.5, textDecoration: 'underline' }}>
                    docs
                  </a>
                </div>
              ))}
            </div>
          </Card>

          <Alert tone="info" title={t('status.outages')}>
            {data.disclaimer} When a provider is unreachable, values are marked <strong>cached</strong> or{' '}
            <strong>stale</strong> with their original timestamp, or shown as <strong>unavailable</strong>. In hybrid
            mode the interface falls back to a synthetic dataset that is labelled <strong>DEMO</strong> on every figure.
            AREV never substitutes an invented value for a real one.
          </Alert>
        </>
      ) : (
        <Card>
          <CardHead title={t('common.unavailable')} icon={<Server size={15} />} />
          <p className="faint" style={{ fontSize: 12 }}>{status.error?.message}</p>
        </Card>
      )}
    </div>
  );
}
