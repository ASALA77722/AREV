/**
 * AREV — Market Map : capitalisation / volume / performance par secteur et
 * par réseau, avec carte thermique interactive et liens vers le catalogue.
 */
import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Grid2X2, Layers, TrendingUp } from 'lucide-react';
import { formatCompactNumber, formatCurrency, formatPercent } from '@arev/shared';
import { usePrefs } from '../providers/app';
import { useQuery } from '../lib/hooks';
import { api, type Envelope } from '../lib/api';
import { Alert, Badge, Card, CardHead, EmptyState, ErrorState, ProvenanceTag, Segmented, Skeleton } from '../components/ui';

interface Sector {
  sector: string;
  marketCap: number;
  volume24h: number;
  share: number;
  assets: number;
  avgChange24h: number | null;
}
interface NetworkRow {
  network: string;
  marketCap: number;
  assets: number;
  share: number;
}
interface Dominance {
  totalMarketCap: number;
  sectors: Sector[];
  networks: NetworkRow[];
  provenance: { source: string; fetchedAt: string; status: string; synthetic?: boolean };
  demo: boolean;
}

type Metric = 'cap' | 'volume' | 'performance';

export default function MapPage() {
  const { t, dateLocale } = usePrefs();
  const [metric, setMetric] = useState<Metric>('cap');
  const query = useQuery<Dominance>('intel:dominance', () => api.get<Envelope<Dominance>>('/api/intelligence/dominance'), {
    staleMs: 180_000,
  });
  const data = query.data;

  const maxCap = useMemo(() => Math.max(1, ...(data?.sectors ?? []).map((s) => s.marketCap)), [data]);

  return (
    <div>
      <div className="page-head">
        <div>
          <span className="eyebrow">{t('nav.tools')}</span>
          <h1 style={{ marginTop: 6 }}>{t('map.title')}</h1>
          <p className="page-head__sub">{t('map.subtitle')}</p>
        </div>
        <div className="page-head__actions">
          <ProvenanceTag provenance={data?.provenance as never} demo={query.demo} />
          <Segmented<Metric>
            label={t('map.sector')}
            value={metric}
            onChange={setMetric}
            options={[
              { id: 'cap', label: t('map.cap') },
              { id: 'volume', label: t('markets.volume') },
              { id: 'performance', label: t('map.performance') },
            ]}
          />
        </div>
      </div>

      {query.error ? <ErrorState message={query.error.message} onRetry={query.refetch} /> : null}

      {query.loading && !data ? (
        <Skeleton height={280} />
      ) : !data ? (
        <EmptyState title={t('common.unavailable')} />
      ) : (
        <>
          <Card style={{ marginBottom: 16 }}>
            <CardHead
              title={`${t('map.sector')} — ${metric === 'cap' ? t('map.cap') : metric === 'volume' ? t('markets.volume') : t('map.performance')}`}
              icon={<Grid2X2 size={15} />}
              sub={`${data.sectors.length} sectors · total ${formatCurrency(data.totalMarketCap, { locale: dateLocale, compact: true })}`}
            />
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fill, minmax(118px, 1fr))',
                gap: 6,
              }}
            >
              {data.sectors.map((s) => {
                const change = s.avgChange24h ?? 0;
                const isPerf = metric === 'performance';
                const ratio =
                  metric === 'cap' ? s.marketCap / maxCap : metric === 'volume' ? s.volume24h / maxCap : Math.min(1, Math.abs(change) / 12);
                const bgColor = isPerf
                  ? change >= 0
                    ? `rgba(32,214,154,${0.1 + Math.min(1, Math.abs(change) / 10) * 0.5})`
                    : `rgba(255,77,94,${0.1 + Math.min(1, Math.abs(change) / 10) * 0.5})`
                  : `rgba(32,214,154,${0.06 + Math.min(1, ratio) * 0.34})`;
                return (
                  <Link
                    key={s.sector}
                    to={`/coins?category=${encodeURIComponent(s.sector)}`}
                    className="card card--interactive"
                    style={{ background: bgColor, padding: 10, minHeight: 84, display: 'flex', flexDirection: 'column', gap: 3 }}
                    title={`${s.sector}: ${formatCurrency(s.marketCap, { locale: dateLocale, compact: true })} · ${s.share.toFixed(1)}% · ${s.assets} assets`}
                  >
                    <span style={{ fontSize: 11.5, fontWeight: 600, lineHeight: 1.25 }}>{s.sector}</span>
                    <span className="mono" style={{ fontSize: 12.5 }}>
                      {metric === 'performance'
                        ? formatPercent(change, dateLocale, 1)
                        : metric === 'volume'
                          ? formatCompactNumber(s.volume24h, dateLocale)
                          : formatCompactNumber(s.marketCap, dateLocale)}
                    </span>
                    <span className="faint" style={{ fontSize: 10, marginTop: 'auto' }}>
                      {s.share.toFixed(1)}% · {s.assets}
                    </span>
                  </Link>
                );
              })}
            </div>
            <Alert tone="info">
              Tile intensity encodes relative {metric === 'performance' ? '24h performance' : metric === 'volume' ? 'volume' : 'capitalisation'} within the tracked universe. Every tile links to the filtered catalogue.
            </Alert>
          </Card>

          <div className="grid grid--2">
            <Card>
              <CardHead title={t('map.networks')} icon={<Layers size={15} />} sub="Capitalisation per network (an asset can appear on several networks)" />
              <div className="stack" style={{ gap: 9 }}>
                {data.networks.slice(0, 14).map((n) => (
                  <Link key={n.network} to={`/coins?network=${encodeURIComponent(n.network)}`}>
                    <div className="row" style={{ fontSize: 12.5, marginBottom: 3 }}>
                      <span style={{ fontWeight: 500 }}>{n.network}</span>
                      <span className="faint" style={{ fontSize: 10.5 }}>{n.assets} assets</span>
                      <span className="spacer" />
                      <span className="mono">{formatCurrency(n.marketCap, { locale: dateLocale, compact: true })}</span>
                    </div>
                    <div className="risk-meter">
                      <span style={{ width: `${Math.min(100, n.share)}%`, background: 'var(--accent)', transition: 'width 600ms var(--ease)' }} />
                    </div>
                  </Link>
                ))}
              </div>
            </Card>

            <Card>
              <CardHead title={t('map.performance')} icon={<TrendingUp size={15} />} sub="Average 24h change per sector" />
              <div className="table-wrap" style={{ border: 'none' }}>
                <table className="table" style={{ minWidth: 380 }}>
                  <thead>
                    <tr>
                      <th>{t('map.sector')}</th>
                      <th>{t('map.cap')}</th>
                      <th>{t('markets.volume')}</th>
                      <th>24h</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.sectors.map((s) => (
                      <tr key={s.sector}>
                        <td>
                          <Link to={`/coins?category=${encodeURIComponent(s.sector)}`} style={{ color: 'inherit' }}>
                            {s.sector}
                          </Link>
                        </td>
                        <td className="mono">{formatCompactNumber(s.marketCap, dateLocale)}</td>
                        <td className="mono">{formatCompactNumber(s.volume24h, dateLocale)}</td>
                        <td className={s.avgChange24h != null && s.avgChange24h >= 0 ? 'up mono' : 'down mono'}>
                          {formatPercent(s.avgChange24h, dateLocale, 1)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </Card>
          </div>
        </>
      )}
    </div>
  );
}
