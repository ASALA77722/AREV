/**
 * AREV — Market Replay.
 * Rejoue les séries historiques fournies (jamais inventées) à la vitesse
 * choisie, avec les actualités de la période. Pause, pas-à-pas, comparaison.
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import { History, Pause, Play, SkipBack, SkipForward } from 'lucide-react';
import { formatCurrency, formatDateTime, formatRelative, type Candle } from '@arev/shared';
import { usePrefs } from '../providers/app';
import { useCandles, useCatalog, useNews } from '../lib/hooks';
import { AssetPicker } from './Charts';
import { Chart } from '../components/Chart';
import { AssetLogo, ChangeText, PriceCell } from '../components/market';
import {
  Alert,
  Badge,
  Button,
  Card,
  CardHead,
  EmptyState,
  Input,
  ProvenanceTag,
  Segmented,
  Skeleton,
} from '../components/ui';

const SPEEDS = [1, 2, 4, 8, 16] as const;

export default function ReplayPage() {
  const { t, prefs, dateLocale } = usePrefs();
  const [assetId, setAssetId] = useState('bitcoin');
  const [assetId2, setAssetId2] = useState<string | null>(null);
  const [pickerOpen, setPickerOpen] = useState<'a' | 'b' | null>(null);
  const [speed, setSpeed] = useState<(typeof SPEEDS)[number]>(2);
  const [playing, setPlaying] = useState(false);
  const [cursor, setCursor] = useState(0);
  const [startDate, setStartDate] = useState('');

  const catalog = useCatalog({ pageSize: 250, sort: 'cap' }, 120_000);
  const candles = useCandles(assetId, '90D');
  const candles2 = useCandles(assetId2 ?? undefined, '90D');
  const news = useNews();

  const series = useMemo(() => candles.data?.candles ?? [], [candles.data]);

  // Positionne le curseur sur la date de départ demandée.
  useEffect(() => {
    if (!series.length) return;
    if (startDate) {
      const target = new Date(startDate).getTime() / 1000;
      const idx = series.findIndex((c) => c.time >= target);
      setCursor(idx >= 0 ? idx : 0);
    } else {
      setCursor(Math.min(series.length - 1, Math.floor(series.length * 0.35)));
    }
    setPlaying(false);
  }, [series, startDate]);

  useEffect(() => {
    if (!playing || series.length === 0) return;
    const timer = setInterval(() => {
      setCursor((c) => {
        if (c >= series.length - 1) {
          setPlaying(false);
          return c;
        }
        return c + 1;
      });
    }, 900 / speed);
    return () => clearInterval(timer);
  }, [playing, speed, series.length]);

  const visible = series.slice(0, cursor + 1);
  const current = series[cursor];
  const asset = catalog.data?.items.find((a) => a.id === assetId);
  const asset2 = assetId2 ? catalog.data?.items.find((a) => a.id === assetId2) : null;

  const periodNews = useMemo(() => {
    if (!current || !news.data) return [];
    const at = current.time * 1000;
    return news.data.filter((n) => Math.abs(new Date(n.publishedAt).getTime() - at) < 36 * 3600 * 1000).slice(0, 5);
  }, [current, news.data]);

  const aligned2 = useMemo(() => {
    if (!candles2.data || !visible.length) return undefined;
    const map = new Map(candles2.data.candles.map((c) => [c.time, c.close]));
    const first = candles2.data.candles[0]?.close ?? 1;
    const firstA = visible[0].close;
    return visible
      .filter((c) => map.has(c.time))
      .map((c) => ({
        time: c.time,
        open: 0,
        high: 0,
        low: 0,
        close: ((map.get(c.time) as number) / first) * 100,
        volume: 0,
      })) as Candle[];
  }, [candles2.data, visible]);

  return (
    <div>
      <div className="page-head">
        <div>
          <span className="eyebrow">{t('nav.tools')}</span>
          <h1 style={{ marginTop: 6 }}>{t('replay.title')}</h1>
          <p className="page-head__sub">{t('replay.subtitle')}</p>
        </div>
        <div className="page-head__actions">
          <ProvenanceTag provenance={candles.provenance} demo={candles.demo} />
        </div>
      </div>

      <Alert tone="info">{t('replay.onlyHistory')}</Alert>

      <Card style={{ marginTop: 14 }}>
        <div className="row row--wrap" style={{ gap: 8, marginBottom: 12 }}>
          <Button size="sm" variant="secondary" onClick={() => setPickerOpen('a')}>
            {asset ? (
              <span className="row" style={{ gap: 6 }}>
                <AssetLogo asset={asset} size="sm" /> {asset.symbol}
              </span>
            ) : (
              assetId
            )}
          </Button>
          <Button size="sm" variant={assetId2 ? 'secondary' : 'ghost'} onClick={() => setPickerOpen('b')}>
            {asset2 ? (
              <span className="row" style={{ gap: 6 }}>
                <AssetLogo asset={asset2} size="sm" /> {asset2.symbol}
              </span>
            ) : (
              '+ Compare'
            )}
          </Button>
          {assetId2 ? (
            <Button size="sm" variant="ghost" onClick={() => setAssetId2(null)}>
              {t('common.remove')}
            </Button>
          ) : null}
          <span className="spacer" />
          <label className="row" style={{ fontSize: 11.5, gap: 6 }}>
            {t('replay.date')}
            <Input
              type="date"
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
              style={{ width: 150, height: 30, fontSize: 11.5 }}
              aria-label={t('replay.date')}
            />
          </label>
        </div>

        {candles.loading && !candles.data ? (
          <Skeleton height={300} />
        ) : series.length === 0 ? (
          <EmptyState title={t('charts.noHistory')} description={candles.error?.message} />
        ) : (
          <>
            <div className="row row--wrap" style={{ gap: 10, marginBottom: 10 }}>
              <div className="row" style={{ gap: 4 }}>
                <Button size="sm" variant="ghost" icon={<SkipBack size={14} />} onClick={() => setCursor((c) => Math.max(0, c - 1))} aria-label={t('replay.stepBack')} />
                <Button
                  size="sm"
                  variant="primary"
                  icon={playing ? <Pause size={14} /> : <Play size={14} />}
                  onClick={() => setPlaying((p) => !p)}
                >
                  {playing ? t('replay.pause') : t('replay.play')}
                </Button>
                <Button size="sm" variant="ghost" icon={<SkipForward size={14} />} onClick={() => setCursor((c) => Math.min(series.length - 1, c + 1))} aria-label={t('replay.stepForward')} />
              </div>
              <Segmented
                label={t('replay.speed')}
                value={String(speed) as string}
                onChange={(v) => setSpeed(Number(v) as typeof speed)}
                options={SPEEDS.map((s) => ({ id: String(s), label: `${s}×` }))}
              />
              <span className="spacer" />
              {current ? (
                <div className="row" style={{ gap: 12 }}>
                  <div style={{ textAlign: 'right' }}>
                    <div className="faint" style={{ fontSize: 10, textTransform: 'uppercase' }}>{t('markets.price')}</div>
                    <div className="mono" style={{ fontSize: 15, fontWeight: 600 }}>
                      {formatCurrency(current.close, { locale: dateLocale })}
                    </div>
                  </div>
                  <div style={{ textAlign: 'right' }}>
                    <div className="faint" style={{ fontSize: 10, textTransform: 'uppercase' }}>{t('common.updated')}</div>
                    <div className="mono" style={{ fontSize: 12 }}>{formatDateTime(new Date(current.time * 1000), dateLocale)}</div>
                  </div>
                </div>
              ) : null}
            </div>

            <input
              type="range"
              min={0}
              max={series.length - 1}
              value={cursor}
              onChange={(e) => setCursor(Number(e.target.value))}
              style={{ width: '100%', accentColor: 'var(--accent)', marginBottom: 10 }}
              aria-label="Timeline"
            />
            <div className="row faint" style={{ fontSize: 10.5, justifyContent: 'space-between', marginBottom: 8 }}>
              <span>{formatDateTime(new Date(series[0].time * 1000), dateLocale)}</span>
              <span>
                {cursor + 1} / {series.length}
              </span>
              <span>{formatDateTime(new Date(series[series.length - 1].time * 1000), dateLocale)}</span>
            </div>

            <Chart
              candles={visible}
              kind="candles"
              indicators={{ volume: true, rsi: false, macd: false, sma20: false, sma50: false, ema200: false, bollinger: false, vwap: false }}
              accent={prefs.accent}
              theme={prefs.theme}
              height={320}
            />

            {assetId2 && aligned2 && aligned2.length > 1 ? (
              <div style={{ marginTop: 12 }}>
                <div className="row" style={{ gap: 6, marginBottom: 6 }}>
                  <Badge tone="accent">Comparison · indexed to 100</Badge>
                  <span className="faint" style={{ fontSize: 11 }}>{asset2?.symbol} vs {asset?.symbol}</span>
                </div>
                <Chart
                  candles={aligned2}
                  kind="line"
                  indicators={{ volume: false, rsi: false, macd: false, sma20: false, sma50: false, ema200: false, bollinger: false, vwap: false }}
                  accent="#6AA6FF"
                  theme={prefs.theme}
                  height={180}
                  showLegend={false}
                />
              </div>
            ) : null}
          </>
        )}
      </Card>

      <Card style={{ marginTop: 14 }}>
        <CardHead title={t('news.title')} sub={current ? `± 36h around ${formatDateTime(new Date(current.time * 1000), dateLocale)}` : ''} icon={<History size={15} />} />
        {periodNews.length === 0 ? (
          <EmptyState title={t('common.noResults')} description={news.demo ? 'Demo news are timestamped relative to now.' : undefined} />
        ) : (
          <div className="stack" style={{ gap: 6 }}>
            {periodNews.map((n) => (
              <a key={n.id} href={n.url} target="_blank" rel="noopener noreferrer nofollow" className="row" style={{ fontSize: 12, gap: 8 }}>
                <span className="faint mono" style={{ fontSize: 10.5, minWidth: 110 }}>
                  {formatDateTime(n.publishedAt, dateLocale)}
                </span>
                <span style={{ flex: 1 }}>{n.title}</span>
                <span className="faint" style={{ fontSize: 10.5 }}>{n.source}</span>
              </a>
            ))}
          </div>
        )}
      </Card>

      <AssetPicker
        open={pickerOpen !== null}
        onClose={() => setPickerOpen(null)}
        assets={catalog.data?.items ?? []}
        onSelect={(a) => {
          if (pickerOpen === 'b') setAssetId2(a.id);
          else setAssetId(a.id);
          setPickerOpen(null);
        }}
      />
    </div>
  );
}
