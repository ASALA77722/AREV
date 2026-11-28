/**
 * AREV — comparateur (jusqu'à 10 actifs).
 * Tableau de métriques, performances normalisées, matrice de corrélation
 * calculée sur des rendements alignés par horodatage.
 */
import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Plus, Search, X } from 'lucide-react';
import {
  formatCompactNumber,
  formatCurrency,
  formatPercent,
  type AssetWithQuote,
  type Candle,
} from '@arev/shared';
import { usePrefs } from '../providers/app';
import { useCatalog, useQuery } from '../lib/hooks';
import { api, qs, type Envelope } from '../lib/api';
import { AssetLogo, ChangeText } from '../components/market';
import { Chart } from '../components/Chart';
import { AssetPicker } from './Charts';
import { Alert, Badge, Button, Card, CardHead, EmptyState, ErrorState, ProvenanceTag, Segmented, Skeleton } from '../components/ui';

interface CompareItem {
  asset: AssetWithQuote;
  series: Candle[];
  provenance: { source: string; fetchedAt: string; status: string; synthetic?: boolean };
  metrics: {
    performance: number | null;
    volatility: number | null;
    volumeAnomaly: { ratio: number; median: number; latest: number } | null;
    trend: { label: string; slopePct: number } | null;
  };
}

interface CompareResponse {
  items: CompareItem[];
  matrix: { a: string; b: string; correlation: number | null }[];
  timeframe: string;
}

const DEFAULT_IDS = ['bitcoin', 'ethereum', 'solana'];

export default function ComparePage() {
  const { t, prefs, dateLocale } = usePrefs();
  const [ids, setIds] = useState<string[]>(DEFAULT_IDS);
  const [timeframe, setTimeframe] = useState<'7D' | '30D' | '90D' | '1Y'>('30D');
  const [pickerOpen, setPickerOpen] = useState(false);
  const catalog = useCatalog({ pageSize: 250, sort: 'cap' }, 120_000);

  const query = useQuery<CompareResponse>(
    `compare:${ids.join(',')}:${timeframe}`,
    () => api.get<Envelope<CompareResponse>>(`/api/compare${qs({ ids: ids.join(','), timeframe })}`),
    { staleMs: 120_000 },
  );

  const items = query.data?.items ?? [];
  const best = useMemo(() => {
    if (items.length === 0) return null;
    return [...items].sort((a, b) => (b.metrics.performance ?? -Infinity) - (a.metrics.performance ?? -Infinity))[0];
  }, [items]);

  /** Séries normalisées à 100 pour un tracé comparable. */
  const normalized = useMemo(() => {
    if (items.length === 0) return [];
    const baseTimes = items[0].series.map((c) => c.time);
    const maps = items.map((item) => ({
      id: item.asset.id,
      symbol: item.asset.symbol,
      map: new Map(item.series.map((c) => [c.time, c.close])),
      first: item.series[0]?.close ?? 1,
    }));
    const out: Candle[] = [];
    for (const time of baseTimes) {
      const values = maps
        .map((m) => {
          const v = m.map.get(time);
          return v != null ? (v / m.first) * 100 : null;
        })
        .filter((v): v is number => v != null);
      if (values.length === 0) continue;
      const avg = values.reduce((a, b) => a + b, 0) / values.length;
      out.push({ time, open: avg, high: avg, low: avg, close: avg, volume: 0 });
    }
    return out;
  }, [items]);

  return (
    <div>
      <div className="page-head">
        <div>
          <span className="eyebrow">{t('nav.tools')}</span>
          <h1 style={{ marginTop: 6 }}>{t('compare.title')}</h1>
          <p className="page-head__sub">{t('compare.subtitle')}</p>
        </div>
        <div className="page-head__actions">
          <ProvenanceTag provenance={query.provenance} demo={query.demo} />
          <Segmented
            label={t('charts.timeframe')}
            value={timeframe}
            onChange={(v) => setTimeframe(v as typeof timeframe)}
            options={[
              { id: '7D', label: '7D' },
              { id: '30D', label: '30D' },
              { id: '90D', label: '90D' },
              { id: '1Y', label: '1Y' },
            ]}
          />
          <Button size="sm" variant="secondary" icon={<Plus size={14} />} onClick={() => setPickerOpen(true)} disabled={ids.length >= 10}>
            {t('compare.addAsset')}
          </Button>
        </div>
      </div>

      <div className="row row--wrap" style={{ gap: 6, marginBottom: 14 }}>
        {ids.map((id) => {
          const a = catalog.data?.items.find((x) => x.id === id);
          return (
            <span key={id} className="chip is-active" style={{ gap: 6 }}>
              {a ? <AssetLogo asset={a} size="sm" /> : null}
              {a?.symbol ?? id}
              <span
                className="chip__x"
                role="button"
                tabIndex={0}
                aria-label={`Remove ${id}`}
                onClick={() => setIds((prev) => prev.filter((x) => x !== id))}
                onKeyDown={(e) => e.key === 'Enter' && setIds((prev) => prev.filter((x) => x !== id))}
              >
                <X size={11} />
              </span>
            </span>
          );
        })}
        {ids.length < 10 ? (
          <button className="chip" onClick={() => setPickerOpen(true)}>
            <Plus size={12} /> {t('compare.addAsset')} ({ids.length}/10)
          </button>
        ) : null}
      </div>

      {query.error ? <ErrorState message={query.error.message} onRetry={query.refetch} /> : null}

      {query.loading && !query.data ? (
        <Skeleton height={200} />
      ) : items.length === 0 ? (
        <EmptyState icon={<Search size={22} />} title={t('common.noResults')} description={t('compare.addAsset')} />
      ) : (
        <>
          <Card style={{ marginBottom: 16 }}>
            <CardHead
              title={t('compare.performance')}
              sub={`Indexed to 100 at window start · ${timeframe}`}
              action={best ? <Badge tone="up">{t('compare.bestPerformer')}: {best.asset.symbol}</Badge> : null}
            />
            {normalized.length > 1 ? (
              <Chart candles={normalized} kind="line" indicators={{ volume: false, rsi: false, macd: false, sma20: false, sma50: false, ema200: false, bollinger: false, vwap: false }} accent={prefs.accent} theme={prefs.theme} height={300} showLegend={false} />
            ) : (
              <EmptyState title={t('common.unavailable')} />
            )}
            <p className="faint" style={{ fontSize: 11, marginTop: 6 }}>
              The line shows the average of the indexed series. Per-asset performance is in the table below.
            </p>
          </Card>

          <div className="table-wrap" style={{ marginBottom: 16 }}>
            <table className="table" style={{ minWidth: 760 }}>
              <thead>
                <tr>
                  <th>{t('compare.metric')}</th>
                  {items.map((it) => (
                    <th key={it.asset.id} style={{ textAlign: 'right' }}>
                      <span className="row" style={{ justifyContent: 'flex-end', gap: 5 }}>
                        <AssetLogo asset={it.asset} size="sm" />
                        {it.asset.symbol}
                      </span>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                <Row label={t('markets.price')} items={items} render={(it) => (it.asset.quote?.price != null ? formatCurrency(it.asset.quote.price, { locale: dateLocale }) : '—')} />
                <Row label={t('markets.marketCap')} items={items} render={(it) => (it.asset.quote?.marketCap != null ? formatCurrency(it.asset.quote.marketCap, { locale: dateLocale, compact: true }) : '—')} />
                <Row label={t('markets.volume')} items={items} render={(it) => (it.asset.quote?.volume24h != null ? formatCompactNumber(it.asset.quote.volume24h, dateLocale) : '—')} />
                <Row label={t('markets.change24h')} items={items} render={(it) => <ChangeText value={it.asset.quote?.change24h} digits={2} />} />
                <Row label={`${t('compare.performance')} (${timeframe})`} items={items} render={(it) => <ChangeText value={it.metrics.performance} digits={2} />} />
                <Row label={t('intel.volatility')} items={items} render={(it) => (it.metrics.volatility != null ? `${it.metrics.volatility.toFixed(1)}%` : '—')} />
                <Row label={t('intel.trend')} items={items} render={(it) => (it.metrics.trend ? <Badge tone={it.metrics.trend.slopePct >= 0 ? 'up' : 'down'}>{it.metrics.trend.label}</Badge> : <span className="faint">—</span>)} />
                <Row label={t('markets.supply')} items={items} render={(it) => (it.asset.quote?.circulatingSupply != null ? formatCompactNumber(it.asset.quote.circulatingSupply, dateLocale) : '—')} />
                <Row label={t('markets.network')} items={items} render={(it) => <span className="faint" style={{ fontSize: 11 }}>{it.asset.networks[0] ?? '—'}</span>} />
                <Row label="Volume vs median" items={items} render={(it) => (it.metrics.volumeAnomaly ? `${it.metrics.volumeAnomaly.ratio.toFixed(2)}×` : '—')} />
              </tbody>
            </table>
          </div>

          <Card>
            <CardHead title={t('intel.correlation')} sub="Pearson correlation on timestamp-aligned log returns (−1 to +1)" />
            <div className="table-wrap" style={{ border: 'none' }}>
              <table className="table" style={{ minWidth: 420 }}>
                <thead>
                  <tr>
                    <th>—</th>
                    {items.map((it) => (
                      <th key={it.asset.id}>{it.asset.symbol}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {items.map((row) => (
                    <tr key={row.asset.id}>
                      <td style={{ fontWeight: 500 }}>{row.asset.symbol}</td>
                      {items.map((col) => {
                        const value =
                          row.asset.id === col.asset.id
                            ? 1
                            : query.data?.matrix.find(
                                (m) =>
                                  (m.a === row.asset.id && m.b === col.asset.id) ||
                                  (m.b === row.asset.id && m.a === col.asset.id),
                              )?.correlation ?? null;
                        const intensity = value == null ? 0 : Math.abs(value);
                        const bg =
                          value == null
                            ? 'transparent'
                            : value >= 0
                              ? `rgba(32,214,154,${0.06 + intensity * 0.24})`
                              : `rgba(255,77,94,${0.06 + intensity * 0.24})`;
                        return (
                          <td key={col.asset.id} className="mono" style={{ background: bg }}>
                            {value == null ? '—' : value.toFixed(2)}
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <Alert tone="info">Correlation is descriptive and regime-dependent. It does not imply causation.</Alert>
          </Card>
        </>
      )}

      <AssetPicker
        open={pickerOpen}
        onClose={() => setPickerOpen(false)}
        assets={catalog.data?.items ?? []}
        multi
        selected={ids}
        onSelect={(a) => {
          setIds((prev) => (prev.includes(a.id) ? prev : [...prev, a.id].slice(0, 10)));
          setPickerOpen(false);
        }}
      />
    </div>
  );
}

function Row({
  label,
  items,
  render,
}: {
  label: string;
  items: CompareItem[];
  render: (item: CompareItem) => React.ReactNode;
}) {
  return (
    <tr>
      <td style={{ fontWeight: 500 }}>{label}</td>
      {items.map((it) => (
        <td key={it.asset.id} className="num" style={{ textAlign: 'right' }}>
          <Link to={`/coins/${encodeURIComponent(it.asset.id)}`}>{render(it)}</Link>
        </td>
      ))}
    </tr>
  );
}
