/**
 * AREV — espace d'analyse graphique.
 * Sélection d'actif, unités de temps, type de graphique, indicateurs, plein
 * écran et sauvegarde de configurations (compte requis pour la sauvegarde).
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Maximize2, Minimize2, Save, Search } from 'lucide-react';
import { TIMEFRAMES, formatCurrency, type AssetWithQuote, type Timeframe } from '@arev/shared';
import { usePrefs, useAuth, useToast } from '../providers/app';
import { useCandles, useCatalog, invalidate, useQuery } from '../lib/hooks';
import { api, qs, type Envelope } from '../lib/api';
import { Chart, DEFAULT_INDICATORS, type ChartKind, type IndicatorFlags } from '../components/Chart';
import { AssetLogo, ChangeText, PriceCell } from '../components/market';
import { Alert, Badge, Button, Card, CardHead, EmptyState, Field, Input, Modal, ProvenanceTag, Segmented, Skeleton } from '../components/ui';

interface SavedChartConfig {
  id: string;
  name: string;
  payload: {
    assetId?: string;
    timeframe?: Timeframe;
    kind?: ChartKind;
    indicators?: Partial<IndicatorFlags>;
  };
  created_at?: string;
}

const INDICATOR_LABELS: [keyof IndicatorFlags, string][] = [
  ['volume', 'Volume'],
  ['rsi', 'RSI (14)'],
  ['macd', 'MACD'],
  ['sma20', 'SMA 20'],
  ['sma50', 'SMA 50'],
  ['ema200', 'EMA 200'],
  ['bollinger', 'Bollinger'],
  ['vwap', 'VWAP'],
];

export default function ChartsPage() {
  const { t, prefs, dateLocale } = usePrefs();
  const { user } = useAuth();
  const { push } = useToast();
  const [params, setParams] = useSearchParams();
  const [assetId, setAssetId] = useState(params.get('asset') ?? 'bitcoin');
  const [timeframe, setTimeframe] = useState<Timeframe>('30D');
  const [kind, setKind] = useState<ChartKind>('candles');
  const [indicators, setIndicators] = useState<IndicatorFlags>({ ...DEFAULT_INDICATORS });
  const [fullscreen, setFullscreen] = useState(false);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [saveOpen, setSaveOpen] = useState(false);
  const [configName, setConfigName] = useState('');
  const wrapRef = useRef<HTMLDivElement>(null);

  const catalog = useCatalog({ pageSize: 250, sort: 'cap' }, 120_000);
  const asset = useMemo(
    () => catalog.data?.items.find((a) => a.id === assetId) ?? null,
    [catalog.data, assetId],
  );
  const candles = useCandles(assetId, timeframe);

  /**
   * Configurations sauvegardées côté serveur (compte requis). Elles sont
   * réellement relues à l'affichage : sauvegarder puis recharger la page
   * restitue la configuration.
   */
  const saved = useQuery<SavedChartConfig[]>(
    user ? 'chart-configs' : null,
    () => api.get<Envelope<SavedChartConfig[]>>('/api/chart-configs'),
    { staleMs: 15_000 },
  );

  const applyConfig = (cfg: SavedChartConfig) => {
    const p = cfg.payload;
    if (p.assetId) setAssetId(p.assetId);
    if (p.timeframe) setTimeframe(p.timeframe);
    if (p.kind) setKind(p.kind);
    if (p.indicators) setIndicators({ ...DEFAULT_INDICATORS, ...p.indicators });
    push({ kind: 'info', title: t('charts.loadConfig'), message: cfg.name });
  };

  useEffect(() => {
    const next = new URLSearchParams(params);
    next.set('asset', assetId);
    setParams(next, { replace: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [assetId]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setFullscreen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const saveConfig = async () => {
    if (!user) {
      push({ kind: 'info', title: t('common.signIn'), message: 'Sign in to save chart configurations.' });
      return;
    }
    try {
      await api.post('/api/chart-configs', {
        name: configName.trim() || `${assetId} ${timeframe}`,
        payload: { assetId, timeframe, kind, indicators },
      });
      push({ kind: 'success', title: t('charts.saveConfig'), message: configName || assetId });
      setSaveOpen(false);
      setConfigName('');
      invalidate('chart-configs');
      saved.refetch();
    } catch (err) {
      push({ kind: 'error', title: t('common.error'), message: (err as Error).message });
    }
  };

  return (
    <div ref={wrapRef}>
      {!fullscreen ? (
        <div className="page-head">
          <div>
            <span className="eyebrow">{t('nav.tools')}</span>
            <h1 style={{ marginTop: 6 }}>{t('nav.charts')}</h1>
            <p className="page-head__sub">Candles, line, volumes, RSI, MACD, moving averages, Bollinger, VWAP.</p>
          </div>
          <div className="page-head__actions">
            <ProvenanceTag provenance={candles.provenance} demo={candles.demo} />
            <Button size="sm" variant="secondary" icon={<Search size={14} />} onClick={() => setPickerOpen(true)}>
              {asset?.symbol ?? assetId}
            </Button>
            <Button size="sm" variant="secondary" icon={<Save size={14} />} onClick={() => setSaveOpen(true)}>
              {t('charts.saveConfig')}
            </Button>
          </div>
        </div>
      ) : null}

      <Card
        style={
          fullscreen
            ? { position: 'fixed', inset: 0, zIndex: 130, borderRadius: 0, display: 'flex', flexDirection: 'column', padding: 12 }
            : undefined
        }
      >
        <div className="row row--wrap" style={{ gap: 10, marginBottom: 10 }}>
          {asset ? (
            <>
              <AssetLogo asset={asset} />
              <div>
                <div style={{ fontWeight: 600, fontSize: 14 }}>{asset.name}</div>
                <div className="faint" style={{ fontSize: 11 }}>{asset.symbol} · {asset.networks[0]}</div>
              </div>
              <div style={{ marginLeft: 8 }}>
                <div className="mono" style={{ fontSize: 16, fontWeight: 600 }}>
                  <PriceCell value={asset.quote?.price} flash />
                </div>
                <ChangeText value={asset.quote?.change24h} digits={2} arrow />
              </div>
            </>
          ) : (
            <Skeleton height={36} width={220} />
          )}
          <span className="spacer" />
          <Segmented<ChartKind>
            label={t('charts.candles')}
            value={kind}
            onChange={setKind}
            options={[
              { id: 'candles', label: t('charts.candles') },
              { id: 'line', label: t('charts.line') },
            ]}
          />
          <Segmented<Timeframe>
            label={t('charts.timeframe')}
            value={timeframe}
            onChange={setTimeframe}
            options={TIMEFRAMES.map((tf) => ({ id: tf, label: tf }))}
          />
          <Button
            size="sm"
            variant="ghost"
            icon={fullscreen ? <Minimize2 size={14} /> : <Maximize2 size={14} />}
            onClick={() => setFullscreen((v) => !v)}
            aria-label={t('charts.fullscreen')}
          >
            <span className="hide-sm">{t('charts.fullscreen')}</span>
          </Button>
        </div>

        <div className="row row--wrap" style={{ gap: 5, marginBottom: 8 }}>
          {INDICATOR_LABELS.map(([key, label]) => (
            <button
              key={key}
              className={`chip ${indicators[key] ? 'is-active' : ''}`}
              aria-pressed={indicators[key]}
              onClick={() => setIndicators((prev) => ({ ...prev, [key]: !prev[key] }))}
              style={{ height: 25, fontSize: 10.5 }}
            >
              {label}
            </button>
          ))}
        </div>

        {candles.loading && !candles.data ? (
          <Skeleton height={fullscreen ? 600 : 480} />
        ) : candles.data?.candles?.length ? (
          <Chart
            candles={candles.data.candles}
            kind={kind}
            indicators={indicators}
            accent={prefs.accent}
            theme={prefs.theme}
            height={fullscreen ? window.innerHeight - 190 : 480}
          />
        ) : (
          <EmptyState title={t('charts.noHistory')} description={candles.error?.message} />
        )}
        {candles.demo && !fullscreen ? (
          <Alert tone="warn">
            <strong>DEMO</strong> — {t('common.synthetic')}. {t('charts.noHistory')} (no external provider reachable).
          </Alert>
        ) : null}
      </Card>

      <Card style={{ marginTop: 14 }}>
        <CardHead
          title={t('charts.savedConfigs')}
          icon={<Save size={15} />}
          sub={user ? undefined : t('common.signIn')}
        />
        {!user ? (
          <p className="faint" style={{ fontSize: 12 }}>
            {t('common.signIn')} — {t('charts.saveConfig')}
          </p>
        ) : saved.loading && !saved.data ? (
          <Skeleton height={54} />
        ) : (saved.data ?? []).length === 0 ? (
          <EmptyState title={t('charts.noSavedConfigs')} />
        ) : (
          <div className="stack" style={{ gap: 6 }}>
            {(saved.data ?? []).map((cfg) => (
              <div key={cfg.id} className="row" style={{ gap: 8, fontSize: 12 }}>
                <span style={{ fontWeight: 500 }}>{cfg.name}</span>
                <Badge tone="neutral">{cfg.payload.timeframe ?? '—'}</Badge>
                <Badge tone="neutral">{cfg.payload.kind ?? 'candles'}</Badge>
                <span className="spacer" />
                <Button size="sm" variant="secondary" onClick={() => applyConfig(cfg)}>
                  {t('charts.loadConfig')}
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={async () => {
                    try {
                      await api.del(`/api/chart-configs/${cfg.id}`);
                      invalidate('chart-configs');
                      saved.refetch();
                    } catch (err) {
                      push({ kind: 'error', title: t('common.error'), message: (err as Error).message });
                    }
                  }}
                >
                  {t('common.delete')}
                </Button>
              </div>
            ))}
          </div>
        )}
      </Card>

      <AssetPicker
        open={pickerOpen}
        onClose={() => setPickerOpen(false)}
        onSelect={(a) => {
          setAssetId(a.id);
          setPickerOpen(false);
        }}
        assets={catalog.data?.items ?? []}
      />

      <Modal open={saveOpen} onClose={() => setSaveOpen(false)} title={t('charts.saveConfig')} footer={
        <>
          <Button variant="ghost" size="sm" onClick={() => setSaveOpen(false)}>{t('common.cancel')}</Button>
          <Button variant="primary" size="sm" onClick={saveConfig}>{t('common.save')}</Button>
        </>
      }>
        <Field label={t('common.name')} hint={user ? 'Saved to your account.' : 'Sign in required.'}>
          <Input value={configName} onChange={(e) => setConfigName(e.target.value)} placeholder={`${asset?.symbol ?? assetId} ${timeframe}`} maxLength={60} />
        </Field>
        <div className="note-box" style={{ marginTop: 12 }}>
          {assetId} · {timeframe} · {kind} · {Object.entries(indicators).filter(([, v]) => v).map(([k]) => k).join(', ') || 'no indicators'}
        </div>
      </Modal>
    </div>
  );
}

export function AssetPicker({
  open,
  onClose,
  onSelect,
  assets,
  multi,
  selected = [],
}: {
  open: boolean;
  onClose: () => void;
  onSelect: (asset: AssetWithQuote) => void;
  assets: AssetWithQuote[];
  multi?: boolean;
  selected?: string[];
}) {
  const { t, dateLocale } = usePrefs();
  const [q, setQ] = useState('');
  const filtered = useMemo(() => {
    const query = q.trim().toLowerCase();
    const list = query
      ? assets.filter(
          (a) =>
            a.name.toLowerCase().includes(query) ||
            a.symbol.toLowerCase().includes(query) ||
            a.networks.some((n) => n.toLowerCase().includes(query)),
        )
      : assets;
    return list.slice(0, 60);
  }, [assets, q]);
  return (
    <Modal open={open} onClose={onClose} title={t('common.search')}>
      <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder={t('markets.searchCoins')} autoFocus aria-label={t('common.search')} />
      <div style={{ maxHeight: 380, overflowY: 'auto', marginTop: 10 }}>
        {filtered.length === 0 ? (
          <EmptyState title={t('common.noResults')} />
        ) : (
          filtered.map((a) => {
            const isSelected = selected.includes(a.id);
            return (
              <button
                key={a.id}
                onClick={() => onSelect(a)}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 9,
                  width: '100%',
                  padding: '8px 6px',
                  borderRadius: 8,
                  textAlign: 'left',
                  background: isSelected && multi ? 'var(--accent-soft)' : 'transparent',
                }}
              >
                <AssetLogo asset={a} size="sm" />
                <span style={{ flex: 1, minWidth: 0 }}>
                  <span style={{ fontSize: 12.5 }}>{a.name}</span>{' '}
                  <span className="faint" style={{ fontSize: 10.5 }}>{a.symbol}</span>
                </span>
                <span className="mono faint" style={{ fontSize: 11 }}>
                  {a.quote?.price != null ? formatCurrency(a.quote.price, { locale: dateLocale }) : '—'}
                </span>
                <ChangeText value={a.quote?.change24h} digits={1} />
              </button>
            );
          })
        )}
      </div>
    </Modal>
  );
}
