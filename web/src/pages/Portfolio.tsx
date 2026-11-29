/**
 * AREV — Portfolio Lab : portefeuilles 100 % virtuels.
 * Bandeau MODE SIMULATION permanent, frais configurables, export CSV,
 * scénarios de choc et réinitialisation. Aucun ordre réel n'est jamais envoyé.
 */
import {
  useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowDownToLine,
  Check,
  Coins,
  Download,
  Plus,
  RotateCcw,
  Trash2,
  TrendingUp,
  Wallet,
} from 'lucide-react';
import { formatCurrency, formatDateTime, formatNumber, formatPercent } from '@arev/shared';
import { useApiError, useAuth, usePrefs, useToast } from '../providers/app';
import { invalidate, useCatalog, usePortfolio, usePortfolios } from '../lib/hooks';
import { api, downloadFile, type Envelope } from '../lib/api';
import { AssetLogo, ChangeText } from '../components/market';
import { AssetPicker } from './Charts';
import {
  Alert,
  Badge,
  Button,
  Card,
  CardHead,
  EmptyState,
  Field,
  Input,
  Modal,
  ProvenanceTag,
  Segmented,
  Select,
  Skeleton,
} from '../components/ui';
import type { PortfolioSummary } from '@arev/shared';

export default function PortfolioPage() {
  const { t, dateLocale } = usePrefs();
  const { user, loading } = useAuth();
  const { push } = useToast();
  const onError = useApiError();
  const portfolios = usePortfolios(Boolean(user));
  const [activeId, setActiveId] = useState<string | null>(null);
  const active = portfolios.data?.find((p) => p.id === activeId) ?? portfolios.data?.[0];
  const summary = usePortfolio(active?.id, Boolean(active));
  const catalog = useCatalog({ pageSize: 250, sort: 'cap' }, 120_000);

  const [createOpen, setCreateOpen] = useState(false);
  const [tradeOpen, setTradeOpen] = useState<'buy' | 'sell' | null>(null);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [tradeAsset, setTradeAsset] = useState<string>('bitcoin');
  const [scenarioOpen, setScenarioOpen] = useState(false);

  useEffect(() => {
    if (!activeId && portfolios.data?.[0]) setActiveId(portfolios.data[0].id);
  }, [portfolios.data, activeId]);

  const refresh = () => {
    invalidate('portfolio');
    invalidate('portfolios');
    portfolios.refetch();
    summary.refetch();
  };

  if (!user && !loading) {
    return (
      <div>
        <div className="page-head">
          <div>
            <h1>{t('portfolio.title')}</h1>
            <p className="page-head__sub">{t('portfolio.subtitle')}</p>
          </div>
        </div>
        {/* Écran de connexion utile : on explique l'intérêt du portefeuille et
            on rappelle qu'il s'agit d'une simulation, sans inventer de chiffres. */}
        <div className="pf-guest">
          <div className="pf-guest__hero">
            <span className="pf-guest__icon" aria-hidden>
              <Wallet size={26} />
            </span>
            <h2 className="pf-guest__title">{t('portfolio.emptyTitle')}</h2>
            <p className="pf-guest__text">{t('portfolio.accountNote')}</p>
            <div className="pf-guest__actions">
              <Link to="/auth" className="btn btn--primary">{t('common.signIn')}</Link>
              <Link to="/auth?mode=signup" className="btn btn--secondary">{t('common.signUp')}</Link>
            </div>
            <p className="pf-guest__note">{t('common.simulationMode')}</p>
          </div>
          <ul className="pf-guest__list">
            {[t('portfolio.guestPoint1'), t('portfolio.guestPoint2'), t('portfolio.guestPoint3')].map((point) => (
              <li key={point}>
                <Check size={15} />
                <span>{point}</span>
              </li>
            ))}
          </ul>
        </div>
      </div>
    );
  }

  const s = summary.data;

  return (
    <div>
      <div className="page-head">
        <div>
          <span className="eyebrow">{t('nav.tools')}</span>
          <h1 style={{ marginTop: 6 }}>
            {t('portfolio.title')} <Badge tone="demo">{t('common.simulationMode')}</Badge>
          </h1>
          <p className="page-head__sub">{t('portfolio.subtitle')}</p>
        </div>
        <div className="page-head__actions">
          <Button size="sm" variant="secondary" icon={<Plus size={14} />} onClick={() => setCreateOpen(true)}>
            {t('portfolio.newPortfolio')}
          </Button>
          {active ? (
            <>
              <Button
                size="sm"
                variant="secondary"
                icon={<Download size={14} />}
                onClick={async () => {
                  try {
                    await downloadFile(`/api/portfolio/${active.id}/export.csv`, `arev-${active.id}.csv`);
                  } catch (err) {
                    onError(err);
                  }
                }}
              >
                CSV
              </Button>
              <Button size="sm" variant="ghost" icon={<RotateCcw size={14} />} onClick={async () => {
                if (!confirm(t('portfolio.reset') + '?')) return;
                try {
                  await api.post(`/api/portfolio/${active.id}/reset`);
                  push({ kind: 'success', title: t('portfolio.reset') });
                  refresh();
                } catch (err) {
                  onError(err);
                }
              }}>
                {t('portfolio.reset')}
              </Button>
            </>
          ) : null}
        </div>
      </div>

      <Alert tone="warn" title={t('common.simulationMode')}>
        {t('portfolio.subtitle')} {t('disclaimer.short')}
      </Alert>

      {portfolios.data && portfolios.data.length > 1 ? (
        <div className="row row--wrap" style={{ gap: 6, margin: '14px 0' }}>
          {portfolios.data.map((p) => (
            <button
              key={p.id}
              className={`chip ${p.id === active?.id ? 'is-active' : ''}`}
              onClick={() => setActiveId(p.id)}
            >
              {p.name}
            </button>
          ))}
        </div>
      ) : null}

      {portfolios.loading ? (
        <Skeleton height={140} />
      ) : portfolios.error && !active ? (
        <EmptyState
          icon={<Wallet size={24} />}
          title={t('common.error')}
          description={portfolios.error.message}
          action={<Button variant="secondary" size="sm" onClick={() => portfolios.refetch()}>{t('common.retry')}</Button>}
        />
      ) : !active ? (
        <EmptyState
          icon={<Wallet size={24} />}
          title={t('portfolio.noPositions')}
          description={t('portfolio.newPortfolio')}
          action={<Button variant="primary" size="sm" onClick={() => setCreateOpen(true)}>{t('portfolio.newPortfolio')}</Button>}
        />
      ) : summary.loading && !s ? (
        <Skeleton height={200} />
      ) : summary.error && !s ? (
        <EmptyState
          icon={<Wallet size={24} />}
          title={t('common.error')}
          description={summary.error.message}
          action={<Button variant="secondary" size="sm" onClick={() => summary.refetch()}>{t('common.retry')}</Button>}
        />
      ) : s ? (
        <>
          <div className="grid grid--kpi" style={{ marginBottom: 16 }}>
            <Card className="kpi">
              <span className="kpi__label">{t('portfolio.totalValue')}</span>
              <span className="kpi__value">{formatCurrency(s.totalValue, { locale: dateLocale })}</span>
              <span className={s.pnl >= 0 ? 'up mono' : 'down mono'} style={{ fontSize: 12 }}>
                {formatPercent(s.pnlPct, dateLocale)} · {formatCurrency(s.pnl, { locale: dateLocale })}
              </span>
            </Card>
            <Card className="kpi">
              <span className="kpi__label">{t('portfolio.cash')}</span>
              <span className="kpi__value">{formatCurrency(s.cash, { locale: dateLocale })}</span>
              <span className="faint" style={{ fontSize: 11 }}>{t('portfolio.fee')}: {s.portfolio.feeBps}</span>
            </Card>
            <Card className="kpi">
              <span className="kpi__label">{t('portfolio.invested')}</span>
              <span className="kpi__value">{formatCurrency(s.invested, { locale: dateLocale })}</span>
              <span className="faint" style={{ fontSize: 11 }}>
                {s.positions.length} {t('portfolio.positions').toLowerCase()}
              </span>
            </Card>
            <Card className="kpi">
              <span className="kpi__label">{t('portfolio.feesPaid')}</span>
              <span className="kpi__value">{formatCurrency(s.feesPaid, { locale: dateLocale })}</span>
            </Card>
            <Card className="kpi">
              <span className="kpi__label">
                {t('portfolio.benchmark')} · {s.benchmark?.symbol ?? 'BTC'}
              </span>
              <span className="kpi__value">
                {s.benchmark?.returnPct != null ? formatPercent(s.benchmark.returnPct, dateLocale) : '—'}
              </span>
              <span className="faint" style={{ fontSize: 11 }}>
                {s.benchmark ? `${s.benchmark.samples} candles` : t('common.unavailable')} ·{' '}
                {s.benchmark?.provenance.status ?? '—'}
              </span>
            </Card>
          </div>

          <div className="grid grid--2">
            <Card>
              <CardHead
                title={t('portfolio.positions')}
                icon={<Coins size={15} />}
                action={
                  <div className="row" style={{ gap: 6 }}>
                    <Button size="sm" variant="primary" onClick={() => { setTradeOpen('buy'); setPickerOpen(true); }}>
                      {t('portfolio.buy')}
                    </Button>
                    <Button size="sm" variant="secondary" onClick={() => { setTradeOpen('sell'); setPickerOpen(true); }}>
                      {t('portfolio.sell')}
                    </Button>
                  </div>
                }
              />
              {s.positions.length === 0 ? (
                <EmptyState icon={<Coins size={20} />} title={t('portfolio.noPositions')} description={t('portfolio.addPositionHint')} />
              ) : (
                <div className="table-wrap" style={{ border: 'none' }}>
                  <table className="table" style={{ minWidth: 520 }}>
                    <thead>
                      <tr>
                        <th>{t('common.asset')}</th>
                        <th>{t('portfolio.quantity')}</th>
                        <th>{t('common.avgCost')}</th>
                        <th>{t('common.price')}</th>
                        <th>{t('common.value')}</th>
                        <th>P/L</th>
                      </tr>
                    </thead>
                    <tbody>
                      {s.positions.map((p) => {
                        const meta = catalog.data?.items.find((a) => a.id === p.assetId);
                        return (
                          <tr key={p.assetId}>
                            <td>
                              <div className="cell-asset">
                                {meta ? <AssetLogo asset={meta} size="sm" /> : null}
                                <span>{p.symbol}</span>
                              </div>
                            </td>
                            <td className="mono">{formatNumber(p.quantity, dateLocale, 6)}</td>
                            <td className="mono">{formatCurrency(p.avgCost, { locale: dateLocale })}</td>
                            <td className="mono">{p.price != null ? formatCurrency(p.price, { locale: dateLocale }) : '—'}</td>
                            <td className="mono">{p.value != null ? formatCurrency(p.value, { locale: dateLocale }) : '—'}</td>
                            <td>
                              <ChangeText value={p.pnlPct} digits={2} />
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
              <div className="card__foot">
                <ProvenanceTag provenance={s.provenance} demo={s.provenance?.synthetic} compact />
                <span className="spacer" />
                <Button size="sm" variant="ghost" icon={<TrendingUp size={13} />} onClick={() => setScenarioOpen(true)}>
                  {t('portfolio.scenario')}
                </Button>
              </div>
            </Card>

            <Card>
              <CardHead title={t('portfolio.allocation')} sub={t('portfolio.pnl')} />
              {s.positions.length === 0 ? (
                <EmptyState title={t('portfolio.noPositions')} />
              ) : (
                <div className="stack" style={{ gap: 12 }}>
                  <div className="risk-meter" style={{ height: 10 }}>
                    {s.positions.map((p, i) => (
                      <span
                        key={p.assetId}
                        style={{
                          width: `${p.allocation ?? 0}%`,
                          background: ['var(--accent)', '#6AA6FF', '#8B7BFF', '#F5B544', '#FF7A8A', '#5EE6B4'][i % 6],
                        }}
                        title={`${p.symbol} ${p.allocation?.toFixed(1)}%`}
                      />
                    ))}
                  </div>
                  {s.positions.map((p, i) => (
                    <div key={p.assetId} className="row" style={{ fontSize: 12 }}>
                      <span style={{ width: 8, height: 8, borderRadius: 99, background: ['var(--accent)', '#6AA6FF', '#8B7BFF', '#F5B544', '#FF7A8A', '#5EE6B4'][i % 6] }} />
                      <span style={{ fontWeight: 500 }}>{p.symbol}</span>
                      <span className="spacer" />
                      <span className="mono faint">{p.allocation?.toFixed(1) ?? '—'}%</span>
                    </div>
                  ))}
                  <div className="row" style={{ fontSize: 12 }}>
                    <span style={{ width: 8, height: 8, borderRadius: 99, background: 'var(--text-faint)' }} />
                    <span>{t('portfolio.cash')}</span>
                    <span className="spacer" />
                    <span className="mono faint">{s.totalValue > 0 ? ((s.cash / s.totalValue) * 100).toFixed(1) : '0'}%</span>
                  </div>
                </div>
              )}
            </Card>
          </div>

          <Card style={{ marginTop: 16 }}>
            <CardHead
              title={t('portfolio.history')}
              sub={`${s.transactions.length} ${t('portfolio.history').toLowerCase()}`}
              icon={<ArrowDownToLine size={15} />}
            />
            {s.transactions.length === 0 ? (
              <EmptyState title={t('portfolio.noPositions')} />
            ) : (
              <div className="table-wrap" style={{ border: 'none' }}>
                <table className="table">
                  <thead>
                    <tr>
                      <th>{t('common.date')}</th>
                      <th>{t('common.asset')}</th>
                      <th>{t('common.side')}</th>
                      <th>{t('portfolio.quantity')}</th>
                      <th>{t('common.price')}</th>
                      <th>{t('portfolio.feeColumn')}</th>
                      <th>{t('common.total')}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {s.transactions.map((tx) => (
                      <tr key={tx.id}>
                        <td className="faint" style={{ fontSize: 11.5 }}>{formatDateTime(tx.at, dateLocale)}</td>
                        <td className="mono">{tx.assetSymbol}</td>
                        <td>
                          <Badge tone={tx.side === 'buy' ? 'up' : 'down'}>{tx.side}</Badge>
                        </td>
                        <td className="mono">{formatNumber(tx.quantity, dateLocale, 6)}</td>
                        <td className="mono">{formatCurrency(tx.price, { locale: dateLocale })}</td>
                        <td className="mono">{formatCurrency(tx.fee, { locale: dateLocale })}</td>
                        <td className="mono">{formatCurrency(tx.total, { locale: dateLocale })}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Card>
        </>
      ) : null}

      <CreatePortfolioModal open={createOpen} onClose={() => setCreateOpen(false)} onCreated={(id) => { setActiveId(id); refresh(); }} />

      <AssetPicker
        open={pickerOpen}
        onClose={() => { setPickerOpen(false); setTradeOpen(null); }}
        assets={catalog.data?.items ?? []}
        onSelect={(a) => {
          setTradeAsset(a.id);
          setPickerOpen(false);
        }}
      />

      {tradeOpen && active ? (
        <TradeModal
          side={tradeOpen}
          portfolioId={active.id}
          assetId={tradeAsset}
          onClose={() => setTradeOpen(null)}
          onDone={() => {
            setTradeOpen(null);
            refresh();
          }}
        />
      ) : null}

      {scenarioOpen && active ? (
        <ScenarioModal portfolioId={active.id} summary={s ?? null} onClose={() => setScenarioOpen(false)} />
      ) : null}
    </div>
  );
}

function CreatePortfolioModal({ open, onClose, onCreated }: { open: boolean; onClose: () => void; onCreated: (id: string) => void }) {
  const { t } = usePrefs();
  const onError = useApiError();
  const [name, setName] = useState('My simulation');
  const [cash, setCash] = useState('100000');
  const [feeBps, setFeeBps] = useState('10');
  const [busy, setBusy] = useState(false);

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={t('portfolio.newPortfolio')}
      footer={
        <>
          <Button variant="ghost" size="sm" onClick={onClose}>{t('common.cancel')}</Button>
          <Button
            variant="primary"
            size="sm"
            loading={busy}
            onClick={async () => {
              setBusy(true);
              try {
                const res = await api.post<Envelope<{ id: string }>>('/api/portfolio', {
                  name: name.trim() || 'Simulation',
                  initialCash: Number(cash),
                  feeBps: Number(feeBps),
                });
                onCreated(res.data.id);
                onClose();
              } catch (err) {
                onError(err);
              } finally {
                setBusy(false);
              }
            }}
          >
            {t('common.confirm')}
          </Button>
        </>
      }
    >
      <div className="stack">
        <Field label={t('common.name')}>
          <Input value={name} onChange={(e) => setName(e.target.value)} maxLength={60} />
        </Field>
        <Field label={t('portfolio.cash')} hint={t('portfolio.virtualOnly')}>
          <Input type="number" min={0} value={cash} onChange={(e) => setCash(e.target.value)} />
        </Field>
        <Field label={t('portfolio.fee')} hint={t('portfolio.feeHint')}>
          <Input type="number" min={0} max={500} value={feeBps} onChange={(e) => setFeeBps(e.target.value)} />
        </Field>
      </div>
    </Modal>
  );
}

function TradeModal({
  side,
  portfolioId,
  assetId,
  onClose,
  onDone,
}: {
  side: 'buy' | 'sell';
  portfolioId: string;
  assetId: string;
  onClose: () => void;
  onDone: () => void;
}) {
  const { t, dateLocale } = usePrefs();
  const onError = useApiError();
  const [qty, setQty] = useState('0.01');
  const [busy, setBusy] = useState(false);
  const catalog = useCatalog({ q: assetId, pageSize: 5 }, 60_000);
  const asset = catalog.data?.items.find((a) => a.id === assetId);

  return (
    <Modal
      open
      onClose={onClose}
      title={side === 'buy' ? t('portfolio.buy') : t('portfolio.sell')}
      footer={
        <>
          <Button variant="ghost" size="sm" onClick={onClose}>{t('common.cancel')}</Button>
          <Button
            variant="primary"
            size="sm"
            loading={busy}
            onClick={async () => {
              setBusy(true);
              try {
                await api.post(`/api/portfolio/${portfolioId}/trade`, {
                  assetId,
                  side,
                  quantity: Number(qty),
                });
                onDone();
              } catch (err) {
                onError(err);
              } finally {
                setBusy(false);
              }
            }}
          >
            {t('common.confirm')}
          </Button>
        </>
      }
    >
      <div className="stack">
        <div className="row">
          {asset ? <AssetLogo asset={asset} /> : null}
          <div>
            <div style={{ fontWeight: 600 }}>{asset?.name ?? assetId}</div>
            <div className="faint mono" style={{ fontSize: 11 }}>
              {asset?.quote?.price != null ? formatCurrency(asset.quote.price, { locale: dateLocale }) : '—'}
            </div>
          </div>
          <span className="spacer" />
          <Badge tone="demo">{t('common.simulationMode')}</Badge>
        </div>
        <Field label={t('portfolio.quantity')}>
          <Input type="number" step="any" min={0} value={qty} onChange={(e) => setQty(e.target.value)} />
        </Field>
        <div className="card" style={{ background: 'var(--surface-2)', padding: 11 }}>
          <div className="row" style={{ fontSize: 12 }}>
            <span className="faint">{t('common.estimatedTotal')}</span>
            <span className="spacer" />
            <span className="mono">
              {asset?.quote?.price != null && Number(qty) > 0
                ? formatCurrency(asset.quote.price * Number(qty), { locale: dateLocale })
                : '—'}
            </span>
          </div>
        </div>
        <Alert tone="warn">{t('portfolio.subtitle')}</Alert>
      </div>
    </Modal>
  );
}

function ScenarioModal({ portfolioId, summary, onClose }: { portfolioId: string; summary: PortfolioSummary | null; onClose: () => void }) {
  const { t, dateLocale } = usePrefs();
  const onError = useApiError();
  const [shock, setShock] = useState('-30');
  const [result, setResult] = useState<{ currentValue: number; projectedValue: number; deltaPct: number; label: string } | null>(null);
  const [busy, setBusy] = useState(false);

  return (
    <Modal
      open
      onClose={onClose}
      title={t('portfolio.scenario')}
      footer={
        <>
          <Button variant="ghost" size="sm" onClick={onClose}>{t('common.close')}</Button>
          <Button
            variant="primary"
            size="sm"
            loading={busy}
            onClick={async () => {
              setBusy(true);
              try {
                const res = await api.post<Envelope<{ currentValue: number; projectedValue: number; deltaPct: number; label: string }>>(
                  `/api/portfolio/${portfolioId}/scenario`,
                  { shocks: { '*': Number(shock) }, label: `Uniform ${shock}%` },
                );
                setResult(res.data);
              } catch (err) {
                onError(err);
              } finally {
                setBusy(false);
              }
            }}
          >
            {t('common.apply')}
          </Button>
        </>
      }
    >
      <div className="stack">
        <Field label={t('portfolio.shockLabel')} hint={t('portfolio.shockHint')}>
          <Input type="number" value={shock} onChange={(e) => setShock(e.target.value)} />
        </Field>
        <div className="row row--wrap" style={{ gap: 6 }}>
          {[-50, -30, -10, 10, 30, 100].map((v) => (
            <button key={v} className="chip" onClick={() => setShock(String(v))}>
              {v > 0 ? `+${v}%` : `${v}%`}
            </button>
          ))}
        </div>
        {result ? (
          <div className="card" style={{ background: 'var(--surface-2)' }}>
            <div className="row">
              <span className="faint" style={{ fontSize: 12 }}>{t('common.current')}</span>
              <span className="mono">{formatCurrency(result.currentValue, { locale: dateLocale })}</span>
              <span className="spacer" />
              <span className="mono" style={{ fontWeight: 600 }}>{formatCurrency(result.projectedValue, { locale: dateLocale })}</span>
            </div>
            <div className="row" style={{ justifyContent: 'flex-end', fontSize: 12 }}>
              <ChangeText value={result.deltaPct} digits={2} />
            </div>
          </div>
        ) : null}
        <Alert tone="warn" title={t('common.simulationMode')}>
          Scenario simulation only. Hypothetical performance is not a prediction and not investment advice.
        </Alert>
      </div>
    </Modal>
  );
}
