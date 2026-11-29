/**
 * AREV — fiche individuelle d'un actif.
 * Onglets : vue d'ensemble, graphique, tokenomics, sécurité/risques, actualités.
 * Chaque bloc de données affiche sa source et sa date (provenance).
 */
import { useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  Check,
  Copy,
  ExternalLink,
  Globe,
  Info,
  LineChart as LineChartIcon,
  Maximize2,
  Minimize2,
  ShieldAlert,
  TriangleAlert,
} from 'lucide-react';
import {
  formatCompactNumber,
  formatCurrency,
  formatDateTime,
  formatNumber,
  formatPercent,
  formatAddress,
  TIMEFRAMES,
  type Timeframe,
} from '@arev/shared';
import { useAsset, useCandles, useMediaQuery, useNews } from '../lib/hooks';
import { usePrefs } from '../providers/app';
import { Chart, DEFAULT_INDICATORS, type ChartKind, type IndicatorFlags } from '../components/Chart';
import { AssetLogo, ChangeText, FavoriteButton, PriceCell } from '../components/market';
import {
  Alert,
  Badge,
  Button,
  Card,
  CardHead,
  EmptyState,
  ErrorState,
  ProvenanceTag,
  Segmented,
  Skeleton,
  Tabs,
} from '../components/ui';

type Tab = 'overview' | 'chart' | 'tokenomics' | 'security' | 'news';

export default function AssetPage() {
  const { id = '' } = useParams();
  const { t, prefs, dateLocale } = usePrefs();
  const navigate = useNavigate();
  const assetQ = useAsset(id);
  const [tab, setTab] = useState<Tab>('overview');
  const [timeframe, setTimeframe] = useState<Timeframe>('30D');
  const [kind, setKind] = useState<ChartKind>('candles');
  /** Graphique agrandi : plein écran sur téléphone, plus haut sur grand écran. */
  const [chartExpanded, setChartExpanded] = useState(false);
  const isMobileViewport = useMediaQuery('(max-width: 900px)');
  const [indicators, setIndicators] = useState<IndicatorFlags>({ ...DEFAULT_INDICATORS, volume: true });
  const candles = useCandles(assetQ.data?.id ?? (id || undefined), timeframe);
  const news = useNews();

  const asset = assetQ.data;
  const q = asset?.quote;
  const relatedNews = useMemo(() => {
    if (!asset || !news.data) return [];
    return news.data
      .filter((n) => n.assets.some((a) => a.assetId === asset.id) || n.title.toLowerCase().includes(asset.name.toLowerCase()))
      .slice(0, 6);
  }, [asset, news.data]);

  if (assetQ.loading && !asset) {
    return (
      <div className="stack">
        <Skeleton height={54} />
        <div className="grid grid--kpi">
          {[0, 1, 2, 3].map((i) => (
            <Skeleton key={i} height={76} />
          ))}
        </div>
        <Skeleton height={320} />
      </div>
    );
  }

  if (assetQ.error || !asset) {
    return (
      <div>
        <Button variant="ghost" size="sm" icon={<ArrowLeft size={14} />} onClick={() => navigate('/markets')}>
          {t('common.back')}
        </Button>
        <EmptyState
          icon={<Info size={22} />}
          title={t('error.notFound')}
          description={assetQ.error?.message ?? t('asset.noData')}
          action={<Button onClick={() => navigate('/markets')}>{t('nav.markets')}</Button>}
        />
      </div>
    );
  }

  return (
    <div>
      <div className="row row--wrap" style={{ gap: 10, marginBottom: 16 }}>
        <Button variant="ghost" size="sm" icon={<ArrowLeft size={14} />} onClick={() => navigate(-1)}>
          {t('common.back')}
        </Button>
        <span className="spacer" />
        <ProvenanceTag provenance={asset.provenance} demo={assetQ.demo} />
      </div>

      <div className="row row--wrap" style={{ gap: 16, marginBottom: 20, alignItems: 'flex-start' }}>
        <AssetLogo asset={asset} size="lg" />
        <div style={{ minWidth: 0 }}>
          <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}>
            <h1 style={{ fontSize: 26 }}>{asset.name}</h1>
            <Badge tone="neutral">{asset.symbol}</Badge>
            {asset.rank ? <Badge tone="neutral">#{asset.rank}</Badge> : null}
            {asset.verification === 'verified' ? (
              <Badge tone="up">
                <Check size={10} /> {t('markets.verified')}
              </Badge>
            ) : asset.verification === 'unverified' ? (
              <Badge tone="warn">{t('markets.unverified')}</Badge>
            ) : (
              <Badge tone="neutral">{t('markets.insufficient')}</Badge>
            )}
          </div>
          <div className="row row--wrap faint" style={{ fontSize: 12, marginTop: 4, gap: 8 }}>
            <span>{asset.networks.join(' · ')}</span>
            {asset.provenance?.source ? (
              <>
                <span>·</span>
                <span>
                  {t('common.source')}: {asset.provenance.source}
                </span>
              </>
            ) : null}
          </div>
        </div>
        <span className="spacer" />
        <div className="row" style={{ gap: 10 }}>
          <div style={{ textAlign: 'right' }}>
            <div className="mono" style={{ fontSize: 24, fontWeight: 600, letterSpacing: '-0.03em' }}>
              <PriceCell value={q?.price} flash />
            </div>
            <div style={{ fontSize: 12 }}>
              <ChangeText value={q?.change24h} digits={2} arrow /> <span className="faint">24h</span>
            </div>
          </div>
          <FavoriteButton assetId={asset.id} symbol={asset.symbol} />
          <Button size="sm" variant="secondary" icon={<LineChartIcon size={14} />} onClick={() => navigate(`/charts?asset=${encodeURIComponent(asset.id)}`)}>
            <span className="hide-sm">{t('asset.chart')}</span>
          </Button>
        </div>
      </div>

      <div className="grid grid--kpi" style={{ marginBottom: 18 }}>
        <Stat label={t('markets.marketCap')} value={q?.marketCap != null ? formatCurrency(q.marketCap, { locale: dateLocale, compact: true }) : null} />
        <Stat label={t('markets.volume')} value={q?.volume24h != null ? formatCurrency(q.volume24h, { locale: dateLocale, compact: true }) : null} />
        <Stat label={t('asset.circulating')} value={q?.circulatingSupply != null ? formatCompactNumber(q.circulatingSupply, dateLocale) : null} extra={asset.symbol} />
        <Stat label={t('asset.fdv')} value={q?.fullyDilutedValuation != null ? formatCurrency(q.fullyDilutedValuation, { locale: dateLocale, compact: true }) : null} />
        <Stat label={t('asset.ath')} value={q?.ath != null ? formatCurrency(q.ath, { locale: dateLocale }) : null} sub={q?.athChangePercentage != null ? <ChangeText value={q.athChangePercentage} digits={1} /> : null} />
        <Stat label={t('markets.change7d')} value={q?.change7d != null ? <ChangeText value={q.change7d} digits={2} /> : null} />
      </div>

      <Tabs<Tab>
        ariaLabel="Asset sections"
        value={tab}
        onChange={setTab}
        tabs={[
          { id: 'overview', label: t('asset.overview') },
          { id: 'chart', label: t('asset.chart') },
          { id: 'tokenomics', label: t('asset.tokenomics') },
          { id: 'security', label: t('asset.security') },
          { id: 'news', label: t('asset.news'), count: relatedNews.length || undefined },
        ]}
      />

      {tab === 'overview' ? (
        <div className="grid grid--2">
          <Card>
            <CardHead title={t('asset.overview')} sub={<ProvenanceTag provenance={asset.provenance} demo={assetQ.demo} compact />} />
            <p style={{ fontSize: 13, color: 'var(--text-dim)', lineHeight: 1.7 }}>
              {asset.description ?? t('asset.noData')}
            </p>
            <hr className="hr" />
            <dl className="keyval">
              <dt>{t('markets.price')}</dt>
              <dd>{q?.price != null ? formatCurrency(q.price, { locale: dateLocale }) : '—'}</dd>
              <dt>{t('asset.total')}</dt>
              <dd>{q?.totalSupply != null ? formatNumber(q.totalSupply, dateLocale) : '—'}</dd>
              <dt>{t('asset.max')}</dt>
              <dd>{q?.maxSupply != null ? formatNumber(q.maxSupply, dateLocale) : '—'}</dd>
              <dt>{t('markets.change1h')}</dt>
              <dd>{formatPercent(q?.change1h, dateLocale)}</dd>
              <dt>{t('markets.change30d')}</dt>
              <dd>{formatPercent(q?.change30d, dateLocale)}</dd>
              <dt>{t('asset.atl')}</dt>
              <dd>{q?.atl != null ? formatCurrency(q.atl, { locale: dateLocale }) : '—'}</dd>
            </dl>
          </Card>

          <Card>
            <CardHead title={t('asset.links')} icon={<Globe size={15} />} />
            <div className="stack" style={{ gap: 8 }}>
              {asset.links?.website ? (
                <a href={asset.links.website} target="_blank" rel="noopener noreferrer" className="btn btn--secondary btn--sm" style={{ justifyContent: 'space-between' }}>
                  {t('asset.links')} <ExternalLink size={12} />
                </a>
              ) : null}
              {asset.links?.whitepaper ? (
                <a href={asset.links.whitepaper} target="_blank" rel="noopener noreferrer" className="btn btn--secondary btn--sm" style={{ justifyContent: 'space-between' }}>
                  Whitepaper <ExternalLink size={12} />
                </a>
              ) : null}
              {asset.links?.explorer ? (
                <a href={asset.links.explorer} target="_blank" rel="noopener noreferrer" className="btn btn--secondary btn--sm" style={{ justifyContent: 'space-between' }}>
                  Explorer <ExternalLink size={12} />
                </a>
              ) : null}
              {!asset.links?.website && !asset.links?.whitepaper && !asset.links?.explorer ? (
                <div className="faint" style={{ fontSize: 12 }}>
                  {t('asset.noData')}
                </div>
              ) : null}
            </div>
            <hr className="hr" />
            <CardHead title={t('asset.contract')} sub={t('markets.network')} />
            {asset.contractAddresses.length === 0 ? (
              <div className="faint" style={{ fontSize: 12 }}>
                {t('asset.noData')}
              </div>
            ) : (
              <div className="stack" style={{ gap: 7 }}>
                {asset.contractAddresses.map((c) => (
                  <div key={`${c.network}-${c.address}`} className="row" style={{ fontSize: 11.5, gap: 6 }}>
                    <Badge tone="neutral">{c.network}</Badge>
                    <abbr title={c.address} className="mono faint" style={{ textDecoration: 'none', flex: 1, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                      {formatAddress(c.address, 10, 6)}
                    </abbr>
                    <CopyButton value={c.address} />
                  </div>
                ))}
              </div>
            )}
          </Card>

          <Card>
            <CardHead title={t('markets.change24h')} sub={t('asset.peerMagnitude')} />
            <div className="stack" style={{ gap: 14, marginTop: 6 }}>
              {(['1h', '24h', '7d', '30d'] as const).map((label) => {
                const value = label === '1h' ? q?.change1h : label === '24h' ? q?.change24h : label === '7d' ? q?.change7d : q?.change30d;
                const max = 30;
                const pct = Math.min(100, (Math.abs(value ?? 0) / max) * 100);
                return (
                  <div key={label}>
                    <div className="row" style={{ justifyContent: 'space-between', fontSize: 11.5, marginBottom: 4 }}>
                      <span className="faint">{label}</span>
                      <ChangeText value={value} digits={2} />
                    </div>
                    <div className="risk-meter">
                      <span
                        style={{
                          width: `${pct}%`,
                          background: (value ?? 0) >= 0 ? 'var(--emerald)' : 'var(--danger)',
                          transition: 'width 600ms var(--ease)',
                        }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </Card>

          <Card>
            <CardHead title={t('asset.news')} sub={t('news.readSource')} />
            {relatedNews.length === 0 ? (
              <EmptyState title={t('common.noResults')} description={t('asset.noNews')} />
            ) : (
              <div className="stack" style={{ gap: 2 }}>
                {relatedNews.map((n) => (
                  <a key={n.id} href={n.url} target="_blank" rel="noopener noreferrer nofollow" style={{ padding: '8px 0', display: 'block', borderBottom: '1px solid var(--line-soft)' }}>
                    <div style={{ fontSize: 12.8, lineHeight: 1.45 }}>{n.title}</div>
                    <div className="faint row" style={{ fontSize: 10.5, gap: 8, marginTop: 2 }}>
                      {n.source} · {formatDateTime(n.publishedAt, dateLocale)}
                    </div>
                  </a>
                ))}
              </div>
            )}
          </Card>
        </div>
      ) : null}

      {tab === 'chart' ? (
        <Card className={chartExpanded ? 'chart-card is-expanded' : 'chart-card'}>
          <CardHead
            title={t('asset.chart')}
            sub={<ProvenanceTag provenance={candles.provenance} demo={candles.demo} />}
            action={
              <div className="row row--wrap" style={{ gap: 8 }}>
                <Segmented<ChartKind>
                  label={t('charts.candles')}
                  value={kind}
                  onChange={setKind}
                  options={[
                    { id: 'candles', label: t('charts.candles') },
                    { id: 'line', label: t('charts.line') },
                  ]}
                />
                <button
                  type="button"
                  className="btn btn--ghost btn--sm"
                  aria-pressed={chartExpanded}
                  onClick={() => setChartExpanded((v) => !v)}
                >
                  {chartExpanded ? <Minimize2 size={14} /> : <Maximize2 size={14} />}
                  <span className="hide-sm">{t('charts.fullscreen')}</span>
                </button>
                <Link to={`/charts?asset=${encodeURIComponent(asset.id)}`} className="btn btn--ghost btn--sm">
                  <ExternalLink size={14} />
                </Link>
              </div>
            }
          />
          <div className="row row--wrap" style={{ gap: 8, marginBottom: 10 }}>
            <Segmented<Timeframe>
              label={t('charts.timeframe')}
              value={timeframe}
              onChange={setTimeframe}
              options={TIMEFRAMES.map((tf) => ({ id: tf, label: tf }))}
            />
            <span className="spacer" />
            <div className="row row--wrap" style={{ gap: 4 }}>
              {([
                ['volume', t('charts.volume')],
                ['rsi', 'RSI'],
                ['macd', 'MACD'],
                ['sma20', 'SMA 20'],
                ['sma50', 'SMA 50'],
                ['bollinger', 'BB'],
                ['vwap', 'VWAP'],
              ] as [keyof IndicatorFlags, string][]).map(([key, label]) => (
                <button
                  key={key}
                  className={`chip ${indicators[key] ? 'is-active' : ''}`}
                  aria-pressed={indicators[key]}
                  onClick={() => setIndicators((prev) => ({ ...prev, [key]: !prev[key] }))}
                  style={{ height: 26, fontSize: 11 }}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>
          {candles.loading && !candles.data ? (
            <Skeleton height={380} />
          ) : candles.data && candles.data.candles.length > 0 ? (
            <Chart
              candles={candles.data.candles}
              kind={kind}
              indicators={indicators}
              accent={prefs.accent}
              theme={prefs.theme}
              height={chartExpanded ? (isMobileViewport ? 460 : 640) : isMobileViewport ? 340 : 420}
            />
          ) : (
            <EmptyState title={t('charts.noHistory')} description={candles.error?.message} icon={<Info size={20} />} />
          )}
          {candles.demo ? (
            <Alert tone="warn">
              <strong>{t('asset.demoBadge')}</strong> {t('charts.noHistory')} — {t('common.synthetic')}.
            </Alert>
          ) : null}
        </Card>
      ) : null}

      {tab === 'tokenomics' ? (
        <div className="grid grid--2">
          <Card>
            <CardHead title={t('asset.tokenomics')} sub={t('common.source') + ': ' + (asset.provenance?.source ?? '—')} />
            <dl className="keyval">
              <dt>{t('asset.circulating')}</dt>
              <dd>{q?.circulatingSupply != null ? formatNumber(q.circulatingSupply, dateLocale) : '—'}</dd>
              <dt>{t('asset.total')}</dt>
              <dd>{q?.totalSupply != null ? formatNumber(q.totalSupply, dateLocale) : '—'}</dd>
              <dt>{t('asset.max')}</dt>
              <dd>{q?.maxSupply != null ? formatNumber(q.maxSupply, dateLocale) : '—'}</dd>
              <dt>% circulating</dt>
              <dd>
                {q?.circulatingSupply != null && q?.maxSupply
                  ? `${((q.circulatingSupply / q.maxSupply) * 100).toFixed(1)}%`
                  : '—'}
              </dd>
              <dt>{t('asset.fdv')}</dt>
              <dd>{q?.fullyDilutedValuation != null ? formatCurrency(q.fullyDilutedValuation, { locale: dateLocale, compact: true }) : '—'}</dd>
              <dt>FDV / MCap</dt>
              <dd>
                {q?.fullyDilutedValuation != null && q?.marketCap
                  ? (q.fullyDilutedValuation / q.marketCap).toFixed(2)
                  : '—'}
              </dd>
            </dl>
          </Card>
          <Card>
            <CardHead title={t('asset.holders')} />
            <EmptyState
              title={t('common.unavailable')}
              description={t('asset.holdersUnavailable')}
            />
            <div className="note-box">
              {t('asset.noData')} — AREV ne remplace jamais une donnée indisponible par une valeur estimée.
            </div>
          </Card>
        </div>
      ) : null}

      {tab === 'security' ? <SecurityTab assetId={asset.id} symbol={asset.symbol} /> : null}

      {tab === 'news' ? (
        <Card>
          <CardHead title={t('asset.news')} action={<ProvenanceTag provenance={news.provenance} demo={news.demo} />} />
          {relatedNews.length === 0 ? (
            <EmptyState title={t('common.noResults')} />
          ) : (
            <div className="stack" style={{ gap: 2 }}>
              {relatedNews.map((n) => (
                <a key={n.id} href={n.url} target="_blank" rel="noopener noreferrer nofollow" style={{ padding: '10px 0', borderBottom: '1px solid var(--line-soft)' }}>
                  <div style={{ fontSize: 13.2, fontWeight: 500, lineHeight: 1.45 }}>{n.title}</div>
                  <div className="dim" style={{ fontSize: 12, marginTop: 3 }}>{n.summary}</div>
                  <div className="faint" style={{ fontSize: 10.5, marginTop: 3 }}>
                    {n.source} · {formatDateTime(n.publishedAt, dateLocale)}
                  </div>
                </a>
              ))}
            </div>
          )}
        </Card>
      ) : null}
    </div>
  );
}

function Stat({ label, value, sub, extra }: { label: string; value: React.ReactNode; sub?: React.ReactNode; extra?: string }) {
  return (
    <Card className="kpi">
      <span className="kpi__label">{label}</span>
      <span className="kpi__value" style={{ fontSize: 16 }}>
        {value ?? '—'}
        {extra ? <span className="faint" style={{ fontSize: 11 }}>{extra}</span> : null}
      </span>
      {sub ? <span style={{ fontSize: 11 }}>{sub}</span> : null}
    </Card>
  );
}

function CopyButton({ value }: { value: string }) {
  const { t } = usePrefs();
  const [copied, setCopied] = useState(false);
  return (
    <button
      className="btn btn--ghost btn--sm btn--icon"
      aria-label={t('common.copy')}
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(value);
          setCopied(true);
          setTimeout(() => setCopied(false), 1500);
        } catch {
          /* clipboard indisponible */
        }
      }}
    >
      {copied ? <Check size={12} style={{ color: 'var(--accent)' }} /> : <Copy size={12} />}
    </button>
  );
}

/** Indicateurs de risque — toujours accompagnés de leurs limites. */
function SecurityTab({ assetId, symbol }: { assetId: string; symbol: string }) {
  const { t } = usePrefs();
  const [checked, setChecked] = useState(false);
  const asset = useAsset(assetId);
  const hasContract = (asset.data?.contractAddresses.length ?? 0) > 0;
  return (
    <div className="grid grid--2">
      <Card>
        <CardHead title={t('scam.title')} icon={<ShieldAlert size={15} />} sub={symbol} />
        <div className="stack" style={{ gap: 10 }}>
          <button className="btn btn--outline btn--sm" onClick={() => setChecked(true)} disabled={checked}>
            {checked ? <Check size={13} /> : null} {checked ? t('asset.checkDone') : t('asset.runChecks')}
          </button>
          {!checked ? (
            <p className="faint" style={{ fontSize: 12 }}>
              Checks are computed from public provider data only. Press the button to run them.
            </p>
          ) : (
            <>
              <RiskRow label={t('scam.contractVerified')} state={hasContract ? 'unknown' : 'na'} detail={hasContract ? t('scam.explorerDependency') : t('scam.noContract')} />
              <RiskRow label={t('scam.mintable')} state="unknown" detail={t('asset.needsBytecode')} />
              <RiskRow label={t('scam.freezable')} state="unknown" detail={t('asset.needsBytecode')} />
              <RiskRow label={t('scam.holderConcentration')} state="unknown" detail={t('asset.needsHolderIndex')} />
              <RiskRow label={t('scam.liquidity')} state="unknown" detail={t('asset.needsDexIndex')} />
            </>
          )}
        </div>
      </Card>
      <Card>
        <CardHead title={t('scam.limits')} icon={<TriangleAlert size={15} />} />
        <ul className="stack" style={{ gap: 8, fontSize: 12, color: 'var(--text-dim)', paddingLeft: 0 }}>
          <li>· AREV ne garantit jamais qu’un token est sans danger.</li>
          <li>· L’absence d’alerte n’est pas une preuve de sécurité.</li>
          <li>· Les vérifications dépendent des données publiques disponibles.</li>
          <li>· Un contrat peut être modifié ou remplacé après analyse.</li>
          <li>· Aucune identité de détenteur n’est déduite d’une adresse.</li>
        </ul>
        <Alert tone="danger" title={t('common.highRisk')}>
          {t('disclaimer.long')}
        </Alert>
      </Card>
    </div>
  );
}

function RiskRow({ label, state, detail }: { label: string; state: 'unknown' | 'na' | 'low' | 'high'; detail: string }) {
  const tone = state === 'high' ? 'down' : state === 'low' ? 'up' : 'neutral';
  return (
    <div style={{ display: 'flex', gap: 10, alignItems: 'flex-start', paddingBottom: 8, borderBottom: '1px solid var(--line-soft)' }}>
      <div style={{ flex: 1 }}>
        <div style={{ fontSize: 12.5, fontWeight: 500 }}>{label}</div>
        <div className="faint" style={{ fontSize: 11, lineHeight: 1.5 }}>{detail}</div>
      </div>
      <Badge tone={tone as 'neutral'}>{state === 'unknown' ? 'unknown' : state === 'na' ? 'n/a' : state}</Badge>
    </div>
  );
}
