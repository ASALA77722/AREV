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
import { invalidate, useCandles, useCatalog, usePortfolio, usePortfolios } from '../lib/hooks';
import { Chart } from '../components/Chart';
import type { Timeframe } from '@arev/shared';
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
import { DataTable, Metric, Periods, Section, Td, Th } from '../components/layout';
import type { PortfolioSummary } from '@arev/shared';

/** Périodes du graphique de référence (mêmes libellés que le reste du site). */
type PfPeriod = '24H' | '1W' | '1M' | '3M' | '1Y';
const PF_PERIODS: { id: PfPeriod; label: string }[] = [
  { id: '24H', label: '24H' },
  { id: '1W', label: '1S' },
  { id: '1M', label: '1M' },
  { id: '3M', label: '3M' },
  { id: '1Y', label: '1A' },
];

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
  /* Évolution de la référence marché : le portefeuille n'a pas d'historique de
     valeur quotidien côté serveur, on n'en fabrique donc pas. On affiche la
     courbe réelle de l'actif de référence sur la période choisie. */
  const [pfPeriod, setPfPeriod] = useState<PfPeriod>('1M');
  const benchTimeframe: Record<PfPeriod, Timeframe> = {
    '24H': '24H',
    '1W': '7D',
    '1M': '30D',
    '3M': '90D',
    '1Y': '1Y',
  };
  const benchCandles = useCandles('bitcoin', benchTimeframe[pfPeriod]);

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
      <div className="pv-page-head">
        <div>
          <h1 className="pv-page-head__title">
            {t('portfolio.title')} <Badge tone="demo">{t('common.simulationMode')}</Badge>
          </h1>
          <p className="pv-page-head__sub">{t('portfolio.subtitle')}</p>
        </div>
        <div className="pv-page-head__actions">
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
      <div className="pv-page-head">
        <div>
          <h1 className="pv-page-head__title">
            {t('portfolio.title')} <Badge tone="demo">{t('common.simulationMode')}</Badge>
          </h1>
          <p className="pv-page-head__sub">{t('portfolio.subtitle')}</p>
        </div>
        <div className="pv-page-head__actions">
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
          <Section
            title={t('portfolio.totalValue')}
            subtitle={`${s.portfolio.name} · ${t('common.simulationMode')}`}
            divider={false}
            action={<ProvenanceTag provenance={s.provenance} demo={s.provenance?.synthetic} compact />}
          >
            <div className="pf-summary">
              <Metric
                size="lg"
                label={t('portfolio.totalValue')}
                value={formatCurrency(s.totalValue, { locale: dateLocale })}
                delta={<ChangeText value={s.pnlPct} digits={2} />}
                hint={`${formatCurrency(s.pnl, { locale: dateLocale })} · ${t('portfolio.pnl')}`}
              />
              <div className="pf-summary__grid">
                <Metric label={t('portfolio.cash')} value={formatCurrency(s.cash, { locale: dateLocale })} hint={`${t('portfolio.fee')} ${s.portfolio.feeBps} bps`} />
                <Metric label={t('portfolio.invested')} value={formatCurrency(s.invested, { locale: dateLocale })} hint={`${s.positions.length} ${t('portfolio.positions').toLowerCase()}`} />
                <Metric label={t('portfolio.feesPaid')} value={formatCurrency(s.feesPaid, { locale: dateLocale })} />
                <Metric
                  label={`${t('portfolio.benchmark')} · ${s.benchmark?.symbol ?? 'BTC'}`}
                  value={s.benchmark?.returnPct != null ? formatPercent(s.benchmark.returnPct, dateLocale) : '\u2014'}
                  hint={s.benchmark?.provenance.status ?? t('common.unavailable')}
                />
              </div>
            </div>
          </Section>

          <Section
            title={t('portfolio.chartTitle')}
            subtitle={t('portfolio.chartSub')}
            action={
              <Periods<PfPeriod>
                ariaLabel={t('portfolio.chartTitle')}
                value={pfPeriod}
                onChange={setPfPeriod}
                items={PF_PERIODS}
              />
            }
          >
            {benchCandles.data?.candles?.length ? (
              <div className="pf-chart">
                <Chart candles={benchCandles.data.candles} kind="line" height={260} showLegend={false} />
              </div>
            ) : (
              <p className="pv-home__empty">
                {benchCandles.error ? benchCandles.error.message : t('common.loading')}
              </p>
            )}
          </Section>

          <div className="pv-grid pv-grid--sidebar">
            <Section
              title={t('portfolio.positions')}
              action={
                <span className="pf-actions">
                  <Button size="sm" variant="primary" onClick={() => { setTradeOpen('buy'); setPickerOpen(true); }}>
                    {t('portfolio.buy')}
                  </Button>
                  <Button size="sm" variant="secondary" onClick={() => { setTradeOpen('sell'); setPickerOpen(true); }}>
                    {t('portfolio.sell')}
                  </Button>
                </span>
              }
            >
              {s.positions.length === 0 ? (
                <EmptyState icon={<Coins size={20} />} title={t('portfolio.noPositions')} description={t('portfolio.addPositionHint')} />
              ) : (
                <>
                  <DataTable className="hide-sm">
                    <thead>
                      <tr>
                        <Th align="start">{t('common.asset')}</Th>
                        <Th>{t('portfolio.quantity')}</Th>
                        <Th>{t('common.avgCost')}</Th>
                        <Th>{t('common.price')}</Th>
                        <Th>{t('common.value')}</Th>
                        <Th>P/L</Th>
                      </tr>
                    </thead>
                    <tbody>
                      {s.positions.map((p) => {
                        const meta = catalog.data?.items.find((a) => a.id === p.assetId);
                        return (
                          <tr key={p.assetId}>
                            <Td align="start">
                              <span className="pv-asset">
                                {meta ? <AssetLogo asset={meta} size="sm" /> : null}
                                <span className="pv-asset__id">
                                  <span className="pv-asset__name">{p.symbol}</span>
                                  <span className="pv-asset__sym">{p.assetId}</span>
                                </span>
                              </span>
                            </Td>
                            <Td>{formatNumber(p.quantity, dateLocale, 6)}</Td>
                            <Td>{formatCurrency(p.avgCost, { locale: dateLocale })}</Td>
                            <Td>{p.price != null ? formatCurrency(p.price, { locale: dateLocale }) : '\u2014'}</Td>
                            <Td>{p.value != null ? formatCurrency(p.value, { locale: dateLocale }) : '\u2014'}</Td>
                            <Td>
                              <ChangeText value={p.pnlPct} digits={2} />
                            </Td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </DataTable>

                  <ul className="mk-lines hide-md">
                    {s.positions.map((p) => {
                      const meta = catalog.data?.items.find((a) => a.id === p.assetId);
                      return (
                        <li key={p.assetId}>
                          <div className="mk-line" style={{ cursor: 'default' }}>
                            {meta ? <AssetLogo asset={meta} size="sm" /> : <span />}
                            <span className="mk-line__id">
                              <span className="mk-line__name">{p.symbol}</span>
                              <span className="mk-line__sub">
                                {formatNumber(p.quantity, dateLocale, 6)} · {formatCurrency(p.avgCost, { locale: dateLocale })}
                              </span>
                            </span>
                            <span className="mk-line__nums">
                              <span className="mk-line__price">
                                {p.value != null ? formatCurrency(p.value, { locale: dateLocale }) : '\u2014'}
                              </span>
                              <span className={`mk-line__change${(p.pnlPct ?? 0) < 0 ? ' is-down' : ''}`}>
                                {formatPercent(p.pnlPct, dateLocale)}
                              </span>
                            </span>
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                </>
              )}
              <div className="pf-foot">
                <Button size="sm" variant="ghost" icon={<TrendingUp size={13} />} onClick={() => setScenarioOpen(true)}>
                  {t('portfolio.scenario')}
                </Button>
              </div>
            </Section>

            <Section title={t('portfolio.allocation')} subtitle={t('portfolio.pnl')}>
              {s.positions.length === 0 ? (
                <p className="pv-home__empty">{t('portfolio.noPositions')}</p>
              ) : (
                <div className="pf-alloc">
                  <div className="pf-alloc__bar">
                    {s.positions.map((p, i) => (
                      <span
                        key={p.assetId}
                        style={{
                          width: `${p.allocation ?? 0}%`,
                          background: ['var(--emerald)', '#6AA6FF', '#8B7BFF', '#F5B544', '#FF7A8A', '#5EE6B4'][i % 6],
                        }}
                        title={`${p.symbol} ${p.allocation?.toFixed(1)}%`}
                      />
                    ))}
                  </div>
                  <div className="pv-list">
                    {s.positions.map((p, i) => (
                      <div key={p.assetId} className="pv-list__row">
                        <span
                          className="pf-alloc__dot"
                          style={{ background: ['var(--emerald)', '#6AA6FF', '#8B7BFF', '#F5B544', '#FF7A8A', '#5EE6B4'][i % 6] }}
                          aria-hidden
                        />
                        <span className="pv-list__id">
                          <span className="pv-list__name">{p.symbol}</span>
                        </span>
                        <span className="pv-list__value">{p.allocation?.toFixed(1) ?? '\u2014'}%</span>
                      </div>
                    ))}
                    <div className="pv-list__row">
                      <span className="pf-alloc__dot" style={{ background: 'var(--text-faint)' }} aria-hidden />
                      <span className="pv-list__id">
                        <span className="pv-list__name">{t('portfolio.cash')}</span>
                      </span>
                      <span className="pv-list__value">
                        {s.totalValue > 0 ? ((s.cash / s.totalValue) * 100).toFixed(1) : '0'}%
                      </span>
                    </div>
                  </div>
                </div>
              )}
            </Section>
          </div>

          <Section
            title={t('portfolio.history')}
            subtitle={`${s.transactions.length} ${t('portfolio.history').toLowerCase()} · ${t('common.simulationMode')}`}
          >
            {s.transactions.length === 0 ? (
              <p className="pv-home__empty">{t('portfolio.noPositions')}</p>
            ) : (
              <>
                <DataTable className="hide-sm">
                  <thead>
                    <tr>
                      <Th align="start">{t('common.date')}</Th>
                      <Th align="start">{t('common.asset')}</Th>
                      <Th align="start">{t('common.side')}</Th>
                      <Th>{t('portfolio.quantity')}</Th>
                      <Th>{t('common.price')}</Th>
                      <Th>{t('portfolio.feeColumn')}</Th>
                      <Th>{t('common.total')}</Th>
                    </tr>
                  </thead>
                  <tbody>
                    {s.transactions.map((tx) => (
                      <tr key={tx.id}>
                        <Td align="start" className="pv-rank">
                          {formatDateTime(tx.at, dateLocale)}
                        </Td>
                        <Td align="start">
                          <span className="pv-num">{tx.assetSymbol}</span>
                        </Td>
                        <Td align="start">
                          <Badge tone={tx.side === 'buy' ? 'up' : 'down'}>{tx.side}</Badge>
                        </Td>
                        <Td>{formatNumber(tx.quantity, dateLocale, 6)}</Td>
                        <Td>{formatCurrency(tx.price, { locale: dateLocale })}</Td>
                        <Td>{formatCurrency(tx.fee, { locale: dateLocale })}</Td>
                        <Td>{formatCurrency(tx.total, { locale: dateLocale })}</Td>
                      </tr>
                    ))}
                  </tbody>
                </DataTable>

                <ul className="mk-lines hide-md">
                  {s.transactions.map((tx) => (
                    <li key={tx.id}>
                      <div className="mk-line" style={{ cursor: 'default' }}>
                        <span className="mk-line__id">
                          <span className="mk-line__name">
                            {tx.assetSymbol} <Badge tone={tx.side === 'buy' ? 'up' : 'down'}>{tx.side}</Badge>
                          </span>
                          <span className="mk-line__sub">{formatDateTime(tx.at, dateLocale)}</span>
                        </span>
                        <span className="mk-line__nums">
                          <span className="mk-line__price">{formatCurrency(tx.total, { locale: dateLocale })}</span>
                          <span className="mk-line__sub">
                            {formatNumber(tx.quantity, dateLocale, 4)} @ {formatCurrency(tx.price, { locale: dateLocale })}
                          </span>
                        </span>
                      </div>
                    </li>
                  ))}
                </ul>
              </>
            )}
          </Section>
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
