/**
 * AREV — Intelligence : analyses explicables (tendance, volatilité,
 * corrélation, dominance sectorielle) et assistant éducatif déterministe.
 * Chaque résultat documente sa méthode et la taille de l'échantillon.
 */
import { useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Brain, Search, Send, Sparkles } from 'lucide-react';
import { formatCompactNumber, formatCurrency, formatPercent } from '@arev/shared';
import { usePrefs } from '../providers/app';
import { useCatalog, useQuery } from '../lib/hooks';
import { api, qs, type Envelope } from '../lib/api';
import { AssetLogo, ChangeText } from '../components/market';
import { AssetPicker } from './Charts';
import {
  Alert,
  Badge,
  Button,
  Card,
  CardHead,
  EmptyState,
  ErrorState,
  Input,
  ProvenanceTag,
  Segmented,
  Select,
  Skeleton,
} from '../components/ui';

interface Analysis {
  asset: { id: string; name: string; symbol: string; networks: string[]; image: string | null };
  timeframe: string;
  provenance: { source: string; fetchedAt: string; status: string };
  indicators: {
    rsi14: number | null;
    macd: number | null;
    macdSignal: number | null;
    macdHistogram: number | null;
    sma50: number | null;
    sma200: number | null;
    ema20: number | null;
    bollinger: { upper: number | null; middle: number | null; lower: number | null };
    vwap: number | null;
    annualizedVolatilityPct: number | null;
    volumeRatio: number | null;
  };
  trend: { label: string; slopePct: number; priceVsSma50: number | null; priceVsSma200: number | null; method: string; sampleSize: number } | null;
  sampleSize: number;
  method: string;
  limitations: string[];
}

interface Dominance {
  totalMarketCap: number;
  sectors: { sector: string; marketCap: number; volume24h: number; share: number; assets: number; avgChange24h: number | null }[];
  networks: { network: string; marketCap: number; assets: number; share: number }[];
  provenance: { source: string; fetchedAt: string; status: string; synthetic?: boolean };
  demo: boolean;
}

const TREND_LABEL: Record<string, { label: string; tone: 'up' | 'down' | 'neutral' }> = {
  strong_up: { label: 'Strong uptrend', tone: 'up' },
  up: { label: 'Uptrend', tone: 'up' },
  sideways: { label: 'Sideways', tone: 'neutral' },
  down: { label: 'Downtrend', tone: 'down' },
  strong_down: { label: 'Strong downtrend', tone: 'down' },
};

export default function IntelligencePage() {
  const { t, dateLocale } = usePrefs();
  const [params] = useSearchParams();
  const [assetId, setAssetId] = useState(params.get('asset') ?? 'bitcoin');
  const [timeframe, setTimeframe] = useState<'30D' | '90D' | '1Y'>('90D');
  const [pickerOpen, setPickerOpen] = useState(false);
  const catalog = useCatalog({ pageSize: 250, sort: 'cap' }, 120_000);

  const analysis = useQuery<Analysis>(
    `intel:${assetId}:${timeframe}`,
    () => api.get<Envelope<Analysis>>(`/api/intelligence/analyze${qs({ assetId, timeframe })}`),
    { staleMs: 120_000 },
  );
  const dominance = useQuery<Dominance>('intel:dominance', () => api.get<Envelope<Dominance>>('/api/intelligence/dominance'), {
    staleMs: 180_000,
  });

  const asset = analysis.data?.asset ?? catalog.data?.items.find((a) => a.id === assetId);
  const ind = analysis.data?.indicators;

  return (
    <div>
      <div className="page-head">
        <div>
          <span className="eyebrow">{t('nav.signals')}</span>
          <h1 style={{ marginTop: 6 }}>{t('intel.title')}</h1>
          <p className="page-head__sub">{t('intel.subtitle')}</p>
        </div>
        <div className="page-head__actions">
          <ProvenanceTag provenance={analysis.provenance} demo={analysis.demo} />
          <Button size="sm" variant="secondary" icon={<Search size={14} />} onClick={() => setPickerOpen(true)}>
            {asset?.symbol ?? assetId}
          </Button>
          <Segmented
            label={t('charts.timeframe')}
            value={timeframe}
            onChange={(v) => setTimeframe(v as typeof timeframe)}
            options={[
              { id: '30D', label: '30D' },
              { id: '90D', label: '90D' },
              { id: '1Y', label: '1Y' },
            ]}
          />
        </div>
      </div>

      {analysis.error ? <ErrorState message={analysis.error.message} onRetry={analysis.refetch} /> : null}

      <div className="grid grid--2" style={{ marginBottom: 16 }}>
        <Card>
          <CardHead
            title={`${asset?.name ?? assetId} — ${t('intel.trend')}`}
            icon={<Brain size={15} />}
            action={analysis.data?.trend ? <Badge tone={TREND_LABEL[analysis.data.trend.label]?.tone ?? 'neutral'}>{TREND_LABEL[analysis.data.trend.label]?.label}</Badge> : null}
          />
          {analysis.loading && !analysis.data ? (
            <Skeleton height={90} />
          ) : analysis.data?.trend ? (
            <div className="stack" style={{ gap: 10 }}>
              <dl className="keyval">
                <dt>Slope over window</dt>
                <dd>{formatPercent(analysis.data.trend.slopePct, dateLocale, 1)}</dd>
                <dt>Price vs SMA50</dt>
                <dd>{formatPercent(analysis.data.trend.priceVsSma50, dateLocale, 2)}</dd>
                <dt>Price vs SMA200</dt>
                <dd>{formatPercent(analysis.data.trend.priceVsSma200, dateLocale, 2)}</dd>
                <dt>{t('intel.method')}</dt>
                <dd style={{ fontFamily: 'var(--font-sans)', textAlign: 'right', fontSize: 11, color: 'var(--text-faint)' }}>
                  {analysis.data.trend.method}
                </dd>
              </dl>
              <div className="note-box">{t('intel.basedOn')} {analysis.data.sampleSize} {t('charts.candles').toLowerCase()} · {analysis.data.timeframe}.</div>
            </div>
          ) : (
            <EmptyState title={t('common.unavailable')} description="Not enough data points for a trend estimate." />
          )}
        </Card>

        <Card>
          <CardHead title={t('intel.volatility')} sub={`${t('charts.timeframe')}: ${timeframe}`} />
          {analysis.loading && !analysis.data ? (
            <Skeleton height={90} />
          ) : (
            <div className="stack" style={{ gap: 12 }}>
              <div className="row" style={{ alignItems: 'baseline', gap: 8 }}>
                <span className="mono" style={{ fontSize: 26, fontWeight: 600 }}>
                  {ind?.annualizedVolatilityPct != null ? `${ind.annualizedVolatilityPct.toFixed(1)}%` : '—'}
                </span>
                <span className="faint" style={{ fontSize: 11 }}>annualised (log returns)</span>
              </div>
              <div className="risk-meter" aria-hidden>
                <span style={{ width: `${Math.min(100, (ind?.annualizedVolatilityPct ?? 0) / 1.5)}%`, background: 'var(--warn)' }} />
              </div>
              <dl className="keyval">
                <dt>RSI (14)</dt>
                <dd>{ind?.rsi14 != null ? ind.rsi14.toFixed(1) : '—'}</dd>
                <dt>MACD hist.</dt>
                <dd>{ind?.macdHistogram != null ? ind.macdHistogram.toFixed(4) : '—'}</dd>
                <dt>VWAP</dt>
                <dd>{ind?.vwap != null ? formatCurrency(ind.vwap, { locale: dateLocale }) : '—'}</dd>
                <dt>Volume ratio vs median</dt>
                <dd>{ind?.volumeRatio != null ? `${ind.volumeRatio.toFixed(2)}×` : '—'}</dd>
              </dl>
            </div>
          )}
        </Card>
      </div>

      <Card style={{ marginBottom: 16 }}>
        <CardHead title={t('intel.dominance')} sub={<ProvenanceTag provenance={dominance.data?.provenance as never} demo={dominance.demo} />} />
        {dominance.loading && !dominance.data ? (
          <Skeleton height={120} />
        ) : dominance.data ? (
          <div className="grid" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(180px, 1fr))', gap: 8 }}>
            {dominance.data.sectors.slice(0, 12).map((s) => (
              <Link key={s.sector} to={`/coins?category=${encodeURIComponent(s.sector)}`} className="card card--interactive" style={{ padding: 11 }}>
                <div className="row" style={{ justifyContent: 'space-between' }}>
                  <span style={{ fontSize: 12, fontWeight: 500 }}>{s.sector}</span>
                  <span className="mono faint" style={{ fontSize: 10.5 }}>{s.assets}</span>
                </div>
                <div className="mono" style={{ fontSize: 14, marginTop: 4 }}>
                  {formatCurrency(s.marketCap, { locale: dateLocale, compact: true })}
                </div>
                <div className="row" style={{ justifyContent: 'space-between', marginTop: 3 }}>
                  <span className="faint" style={{ fontSize: 10.5 }}>{s.share.toFixed(1)}% of total</span>
                  <ChangeText value={s.avgChange24h} digits={1} />
                </div>
                <div className="risk-meter" style={{ marginTop: 6 }}>
                  <span style={{ width: `${Math.min(100, s.share)}%`, background: 'var(--accent)' }} />
                </div>
              </Link>
            ))}
          </div>
        ) : (
          <EmptyState title={t('common.unavailable')} />
        )}
      </Card>

      <div className="grid grid--2">
        <Card>
          <CardHead title={t('intel.method')} sub="Transparency" />
          <div className="stack" style={{ gap: 8, fontSize: 12, color: 'var(--text-dim)', lineHeight: 1.65 }}>
            <p>{analysis.data?.method ?? 'Indicators are computed server-side from the candle series only.'}</p>
            <ul style={{ paddingLeft: 14, listStyle: 'disc' }}>
              {(analysis.data?.limitations ?? [
                'Indicators describe past behaviour; they do not predict returns.',
                'Short windows produce unstable estimates.',
              ]).map((l) => (
                <li key={l}>{l}</li>
              ))}
            </ul>
          </div>
        </Card>
        <AskPanel />
      </div>

      <Card style={{ marginTop: 16 }}>
        <CardHead title={t('intel.correlation')} sub={t('compare.subtitle')} action={<Link to="/compare" className="btn btn--ghost btn--sm">{t('compare.title')}</Link>} />
        <p className="faint" style={{ fontSize: 12 }}>
          Correlation matrices are computed on timestamp-aligned log returns. Open the comparator to build one for up to
          ten assets.
        </p>
      </Card>

      <AssetPicker
        open={pickerOpen}
        onClose={() => setPickerOpen(false)}
        assets={catalog.data?.items ?? []}
        onSelect={(a) => {
          setAssetId(a.id);
          setPickerOpen(false);
        }}
      />
    </div>
  );
}

interface AskResponse {
  answer: string;
  engine: string;
  aiEnabled: boolean;
  note: string;
  links: { label: string; href: string }[];
}

function AskPanel() {
  const { t } = usePrefs();
  const [question, setQuestion] = useState('');
  const [answer, setAnswer] = useState<AskResponse | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const ask = async () => {
    if (question.trim().length < 3) return;
    setBusy(true);
    setError(null);
    try {
      const res = await api.post<Envelope<AskResponse>>('/api/intelligence/ask', { question: question.trim() });
      setAnswer(res.data);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card>
      <CardHead title={t('intel.ask')} icon={<Sparkles size={15} />} action={<Badge tone="neutral">{t('intel.rulesOnly')}</Badge>} />
      <div className="row" style={{ gap: 6 }}>
        <Input
          value={question}
          onChange={(e) => setQuestion(e.target.value)}
          placeholder={t('intel.askPlaceholder')}
          onKeyDown={(e) => e.key === 'Enter' && ask()}
          aria-label={t('intel.ask')}
        />
        <Button variant="primary" size="sm" icon={<Send size={13} />} loading={busy} onClick={ask} disabled={question.trim().length < 3}>
          {t('common.submit')}
        </Button>
      </div>
      <div className="row row--wrap" style={{ gap: 5, marginTop: 8 }}>
        {['Explain RSI', 'What is MACD?', 'Volatility meaning', 'Liquidity', 'Correlation'].map((s) => (
          <button key={s} className="chip" style={{ height: 24, fontSize: 10.5 }} onClick={() => setQuestion(s)}>
            {s}
          </button>
        ))}
      </div>
      {error ? <Alert tone="danger">{error}</Alert> : null}
      {answer ? (
        <div className="stack" style={{ gap: 8, marginTop: 12 }}>
          <p style={{ fontSize: 12.5, lineHeight: 1.7, color: 'var(--text-dim)' }}>{answer.answer}</p>
          <Alert tone="info">{answer.note}</Alert>
          {answer.links.length > 0 ? (
            <div className="row" style={{ gap: 6 }}>
              {answer.links.map((l) => (
                <Link key={l.href} to={l.href} className="btn btn--ghost btn--sm">
                  {l.label}
                </Link>
              ))}
            </div>
          ) : null}
        </div>
      ) : (
        <p className="faint" style={{ fontSize: 11.5, marginTop: 10 }}>
          {t('intel.assistantOff')}
        </p>
      )}
    </Card>
  );
}
