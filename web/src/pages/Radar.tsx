/**
 * AREV — Radar : détection d'anomalies + règles d'alerte personnalisables.
 * Chaque signal expose valeur observée, référence, fenêtre, confiance,
 * fraîcheur et source. Aucun signal n'est présenté comme une recommandation.
 */
import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Bell, BellPlus, Radar as RadarIcon, Trash2 } from 'lucide-react';
import { formatDateTime, formatNumber, formatRelative, type MessageKey, type SignalKind } from '@arev/shared';
import { useAuth, usePrefs, useToast, useApiError } from '../providers/app';
import { useAlerts, useRadar, invalidate } from '../lib/hooks';
import { api } from '../lib/api';
import { AssetLogo } from '../components/market';
import {
  Alert,
  Badge,
  Button,
  Card,
  CardHead,
  Chip,
  EmptyState,
  ErrorState,
  Field,
  Input,
  Modal,
  ProvenanceTag,
  Select,
  Skeleton,
} from '../components/ui';

const SIGNAL_LABELS: Record<SignalKind, string> = {
  price_spike: 'radar.priceSpike',
  price_drop: 'radar.priceDrop',
  volume_anomaly: 'radar.volumeAnomaly',
  new_asset: 'radar.newAsset',
  marketcap_shift: 'radar.marketcapShift',
  liquidity_event: 'radar.liquidityEvent',
  onchain_activity: 'radar.onchainActivity',
  data_change: 'radar.dataChange',
};

const KINDS: SignalKind[] = ['price_spike', 'price_drop', 'volume_anomaly', 'new_asset'];

export default function RadarPage() {
  const { t, dateLocale } = usePrefs();
  const { user } = useAuth();
  const [kind, setKind] = useState<SignalKind | ''>('');
  const radar = useRadar(kind || undefined);
  const alerts = useAlerts(Boolean(user));
  const [createOpen, setCreateOpen] = useState(false);

  const signals = radar.data ?? [];
  const grouped = useMemo(() => {
    const map = new Map<SignalKind, typeof signals>();
    for (const s of signals) {
      const list = map.get(s.kind) ?? [];
      list.push(s);
      map.set(s.kind, list);
    }
    return [...map.entries()];
  }, [signals]);

  return (
    <div>
      <div className="page-head">
        <div>
          <span className="eyebrow">{t('nav.signals')}</span>
          <h1 style={{ marginTop: 6 }}>{t('radar.title')}</h1>
          <p className="page-head__sub">{t('radar.subtitle')}</p>
        </div>
        <div className="page-head__actions">
          <ProvenanceTag provenance={radar.provenance} demo={radar.demo} />
          <Button size="sm" variant="secondary" icon={<BellPlus size={14} />} onClick={() => setCreateOpen(true)}>
            {t('radar.createAlert')}
          </Button>
        </div>
      </div>

      <Alert tone="info" title={t('radar.notAdvice')}>
        Signals describe observed statistical deviations only. A signal is not a buy or sell recommendation and does not
        imply an expected future move.
      </Alert>

      <div className="row row--wrap" style={{ gap: 6, margin: '14px 0' }}>
        <Chip active={kind === ''} onClick={() => setKind('')}>
          {t('common.all')} ({signals.length})
        </Chip>
        {KINDS.map((k) => (
          <Chip key={k} active={kind === k} onClick={() => setKind(k)}>
            {t(SIGNAL_LABELS[k] as MessageKey)}
          </Chip>
        ))}
      </div>

      {radar.error && !radar.data ? (
        <ErrorState message={radar.error.message} onRetry={radar.refetch} />
      ) : radar.loading && !radar.data ? (
        <div className="stack">
          {[0, 1, 2, 3].map((i) => (
            <Skeleton key={i} height={62} />
          ))}
        </div>
      ) : signals.length === 0 ? (
        <EmptyState icon={<RadarIcon size={22} />} title={t('common.noResults')} description={t('radar.noAnomaly')} />
      ) : (
        <div className="stack" style={{ gap: 10 }}>
          {signals.map((s) => (
            <Card key={s.id} className="card--hover" style={{ padding: 13 }}>
              <div className="row row--wrap" style={{ gap: 10 }}>
                <Badge
                  tone={s.kind === 'price_spike' ? 'up' : s.kind === 'price_drop' ? 'down' : s.kind === 'new_asset' ? 'accent' : 'warn'}
                >
                  {t(SIGNAL_LABELS[s.kind] as MessageKey)}
                </Badge>
                <Link to={`/coins/${encodeURIComponent(s.assetId)}`} className="row" style={{ gap: 6, fontWeight: 500 }}>
                  {s.assetSymbol}
                  <span className="faint" style={{ fontSize: 11 }}>{s.assetName}</span>
                </Link>
                <span className="spacer" />
                <Badge tone={s.confidence === 'high' ? 'up' : s.confidence === 'medium' ? 'warn' : 'neutral'}>
                  {t('radar.confidence')}: {s.confidence}
                </Badge>
              </div>
              <div className="row row--wrap" style={{ gap: 18, marginTop: 9, fontSize: 12 }}>
                <div>
                  <div className="faint" style={{ fontSize: 10, textTransform: 'uppercase', letterSpacing: '0.06em' }}>
                    {t('radar.observed')}
                  </div>
                  <div className="mono">{formatSignalValue(s.metric, s.observedValue, dateLocale)}</div>
                </div>
                <div>
                  <div className="faint" style={{ fontSize: 10, textTransform: 'uppercase', letterSpacing: '0.06em' }}>
                    {t('radar.comparison')}
                  </div>
                  <div className="mono">{formatSignalValue(s.metric, s.comparisonValue, dateLocale)}</div>
                </div>
                <div>
                  <div className="faint" style={{ fontSize: 10, textTransform: 'uppercase', letterSpacing: '0.06em' }}>{t('common.window')}</div>
                  <div className="mono">{s.window}</div>
                </div>
                <div>
                  <div className="faint" style={{ fontSize: 10, textTransform: 'uppercase', letterSpacing: '0.06em' }}>{t('common.source')}</div>
                  <div className="mono">{s.provenance.source}</div>
                </div>
                <div>
                  <div className="faint" style={{ fontSize: 10, textTransform: 'uppercase', letterSpacing: '0.06em' }}>{t('common.freshness')}</div>
                  <div className="mono" title={formatDateTime(s.provenance.fetchedAt, dateLocale)}>
                    {formatRelative(s.provenance.fetchedAt, dateLocale)}
                  </div>
                </div>
                <div className="spacer" />
                <span className="faint" style={{ fontSize: 11 }}>{formatDateTime(s.at, dateLocale)}</span>
              </div>
            </Card>
          ))}
        </div>
      )}

      <div style={{ marginTop: 26 }}>
        <div className="page-head">
          <div>
            <h2>{t('radar.myAlerts')}</h2>
            <p className="page-head__sub">{t('radar.alerts')}</p>
          </div>
        </div>
        {!user ? (
          <EmptyState
            icon={<Bell size={22} />}
            title={t('radar.myAlerts')}
            description={t('radar.signInAlerts')}
            action={<Link to="/auth" className="btn btn--primary btn--sm">{t('common.signIn')}</Link>}
          />
        ) : (alerts.data ?? []).length === 0 ? (
          <EmptyState icon={<Bell size={22} />} title={t('radar.noAlerts')} description={t('radar.createAlert')} action={<Button size="sm" onClick={() => setCreateOpen(true)}>{t('radar.createAlert')}</Button>} />
        ) : (
          <Card style={{ padding: 0 }}>
            <div className="table-wrap" style={{ border: 'none' }}>
              <table className="table">
                <thead>
                  <tr>
                    <th>{t('common.asset')}</th>
                    <th>{t('common.rule')}</th>
                    <th>{t('common.threshold')}</th>
                    <th>{t('common.status')}</th>
                    <th aria-label={t('common.actions')} />
                  </tr>
                </thead>
                <tbody>
                  {(alerts.data ?? []).map((a) => (
                    <tr key={a.id}>
                      <td className="mono">{a.assetId ?? 'any'}</td>
                      <td>{a.kind.replace(/_/g, ' ')}</td>
                      <td className="mono">{formatNumber(a.threshold, dateLocale, 4)}</td>
                      <td>
                        <Badge tone={a.triggeredAt ? 'accent' : 'neutral'}>
                          {a.triggeredAt ? `triggered ${formatRelative(a.triggeredAt, dateLocale)}` : 'armed'}
                        </Badge>
                      </td>
                      <td>
                        <Button
                          size="sm"
                          variant="ghost"
                          icon={<Trash2 size={13} />}
                          aria-label={t('common.delete')}
                          onClick={async () => {
                            await api.del(`/api/alerts/${a.id}`);
                            invalidate('alerts');
                            alerts.refetch();
                          }}
                        />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>
        )}
      </div>

      <CreateAlertModal open={createOpen} onClose={() => setCreateOpen(false)} onCreated={() => alerts.refetch()} />
    </div>
  );
}

function formatSignalValue(metric: string, value: number, locale: string): string {
  if (metric.endsWith('_pct')) return `${value > 0 ? '+' : ''}${value.toFixed(2)}%`;
  return value >= 1000 ? new Intl.NumberFormat(locale, { notation: 'compact', maximumFractionDigits: 2 }).format(value) : formatNumber(value, locale, 4);
}

function CreateAlertModal({ open, onClose, onCreated }: { open: boolean; onClose: () => void; onCreated: () => void }) {
  const { t } = usePrefs();
  const { push } = useToast();
  const onError = useApiError();
  const [assetId, setAssetId] = useState('bitcoin');
  const [kind, setKind] = useState<'price_above' | 'price_below' | 'change_24h_above' | 'change_24h_below' | 'volume_above'>('change_24h_above');
  const [threshold, setThreshold] = useState('5');
  const [busy, setBusy] = useState(false);

  const submit = async () => {
    setBusy(true);
    try {
      await api.post('/api/alerts', { assetId: assetId.trim() || null, kind, threshold: Number(threshold) });
      push({ kind: 'success', title: t('radar.createAlert'), message: `${kind} ${assetId}` });
      onCreated();
      onClose();
    } catch (err) {
      onError(err);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={t('radar.createAlert')}
      footer={
        <>
          <Button variant="ghost" size="sm" onClick={onClose}>{t('common.cancel')}</Button>
          <Button variant="primary" size="sm" loading={busy} onClick={submit}>{t('common.save')}</Button>
        </>
      }
    >
      <div className="stack">
        <Field label={t('radar.assetId')} hint={t('radar.assetIdHint')}>
          <Input value={assetId} onChange={(e) => setAssetId(e.target.value)} />
        </Field>
        <Field label={t('common.rule')}>
          <Select value={kind} onChange={(e) => setKind(e.target.value as typeof kind)}>
            <option value="price_above">{t('radar.priceAbove')}</option>
            <option value="price_below">{t('radar.priceBelow')}</option>
            <option value="change_24h_above">{t('radar.change24hAbove')}</option>
            <option value="change_24h_below">{t('radar.change24hBelow')}</option>
            <option value="volume_above">{t('radar.volumeAbove')}</option>
          </Select>
        </Field>
        <Field label={t('common.threshold')}>
          <Input type="number" step="any" value={threshold} onChange={(e) => setThreshold(e.target.value)} />
        </Field>
        <Alert tone="warn">{t('radar.notAdvice')}</Alert>
      </div>
    </Modal>
  );
}
