/**
 * AREV — tableau de bord.
 * Widgets réorganisables (glisser-déposer + clavier), masquables et persistés
 * par utilisateur/navigateur. Chaque widget affiche la provenance de sa donnée.
 */
import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  ArrowDownRight,
  ArrowRight,
  ArrowUpRight,
  Bell,
  CalendarClock,
  Check,
  ChevronDown,
  ChevronRight,
  Circle,
  Eye,
  EyeOff,
  Flame,
  GripVertical,
  LayoutDashboard,
  LayoutGrid,
  Newspaper,
  PieChart,
  RotateCcw,
  Search,
  Settings2,
  TrendingUp,
  Trophy,
  Wallet,
  X,
} from 'lucide-react';
import {
  type NewsItem,
  formatCompactNumber,
  formatCurrency,
  formatDateTime,
  formatPercent,
  formatRelative,
  type AssetWithQuote,
} from '@arev/shared';
import { useAuth, usePrefs, useWatchlist } from '../providers/app';
import { useAlerts, useCandles, useCatalog, useEvents, useGlobal, useMediaQuery, useNews, usePortfolio, usePortfolios, useRadar, invalidate } from '../lib/hooks';
import { AssetLogo, ChangeText, FavoriteButton, MarketCapCell, PriceCell, Sparkline, VolumeCell } from '../components/market';
import { Metric, Panel, Section, SectionLink } from '../components/layout';
import { Badge, Button, Card, CardHead, EmptyState, ErrorState, ProvenanceTag, Segmented, Skeleton } from '../components/ui';

type WidgetId =
  | 'kpis'
  | 'marketMood'
  | 'movers'
  | 'heatmap'
  | 'news'
  | 'calendar'
  | 'portfolio'
  | 'watchlist'
  | 'radar';

const DEFAULT_ORDER: WidgetId[] = ['kpis', 'marketMood', 'movers', 'heatmap', 'news', 'portfolio', 'watchlist', 'radar', 'calendar'];
const WIDGET_LABELS: Record<WidgetId, string> = {
  kpis: 'Global KPIs',
  marketMood: 'Fear & Greed',
  movers: 'Gainers / losers',
  heatmap: 'Heatmap',
  news: 'Major news',
  calendar: 'Economic calendar',
  portfolio: 'Portfolio preview',
  watchlist: 'Watchlist',
  radar: 'Radar signals',
};
const LAYOUT_KEY = 'arev:dashboard:v1';
const HOME_VIEW_KEY = 'arev:home:view';
type HomeView = 'app' | 'widgets';

interface Layout {
  order: WidgetId[];
  hidden: WidgetId[];
}

function loadLayout(): Layout {
  try {
    const raw = localStorage.getItem(LAYOUT_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Layout;
      const valid = parsed.order.filter((w) => DEFAULT_ORDER.includes(w));
      const missing = DEFAULT_ORDER.filter((w) => !valid.includes(w));
      return { order: [...valid, ...missing], hidden: parsed.hidden.filter((w) => DEFAULT_ORDER.includes(w)) };
    }
  } catch {
    /* layout corrompu : on repart du défaut */
  }
  return { order: DEFAULT_ORDER, hidden: [] };
}

export default function DashboardPage() {
  const { t, prefs, dateLocale } = usePrefs();
  const { user } = useAuth();
  const { ids: favoriteIds } = useWatchlist();
  const navigate = useNavigate();
  const glob = useGlobal();
  const catalog = useCatalog({ pageSize: 250, sort: 'cap' }, 90_000);
  const news = useNews();
  const events = useEvents();
  const radar = useRadar();
  const portfolios = usePortfolios(Boolean(user));
  const firstPortfolio = portfolios.data?.[0];
  const portfolio = usePortfolio(firstPortfolio?.id, Boolean(firstPortfolio));
  const alerts = useAlerts(Boolean(user));

  /**
   * Deux présentations du même contenu :
   *  · « app »    — accueil de type application (héros marché, tuiles, vedette,
   *                 palmarès, actualités). C'est l'accueil par défaut.
   *  · « widgets » — tableau de bord dense, personnalisable (glisser-déposer).
   * Le choix est mémorisé ; les widgets restent donc accessibles sans régression.
   */
  const [view, setView] = useState<HomeView>(() =>
    localStorage.getItem(HOME_VIEW_KEY) === 'widgets' ? 'widgets' : 'app',
  );
  const changeView = useCallback((next: HomeView) => {
    setView(next);
    try {
      localStorage.setItem(HOME_VIEW_KEY, next);
    } catch {
      /* stockage indisponible : le choix ne survivra pas au rechargement */
    }
  }, []);

  const [layout, setLayout] = useState<Layout>(loadLayout);
  const [editing, setEditing] = useState(false);
  const [dragId, setDragId] = useState<WidgetId | null>(null);
  const [justSaved, setJustSaved] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);
  const mobileChart = useMediaQuery('(max-width: 900px)');

  const persist = useCallback((next: Layout) => {
    setLayout(next);
    try {
      localStorage.setItem(LAYOUT_KEY, JSON.stringify(next));
    } catch {
      /* ignore */
    }
  }, []);

  const move = useCallback(
    (id: WidgetId, delta: number) => {
      const order = [...layout.order];
      const i = order.indexOf(id);
      const j = i + delta;
      if (i < 0 || j < 0 || j >= order.length) return;
      [order[i], order[j]] = [order[j], order[i]];
      persist({ ...layout, order });
    },
    [layout, persist],
  );

  const toggleHidden = useCallback(
    (id: WidgetId) => {
      const hidden = layout.hidden.includes(id) ? layout.hidden.filter((h) => h !== id) : [...layout.hidden, id];
      persist({ ...layout, hidden });
    },
    [layout, persist],
  );

  const onDrop = useCallback(
    (target: WidgetId) => {
      if (!dragId || dragId === target) return;
      const order = [...layout.order];
      const from = order.indexOf(dragId);
      const to = order.indexOf(target);
      order.splice(from, 1);
      order.splice(to, 0, dragId);
      persist({ ...layout, order });
      setDragId(null);
    },
    [dragId, layout, persist],
  );

  const assets = catalog.data?.items ?? [];
  const gainers = useMemo(
    () =>
      [...assets]
        .filter((a) => a.quote?.change24h != null && (a.quote?.marketCap ?? 0) > 1e8)
        .sort((a, b) => (b.quote!.change24h ?? 0) - (a.quote!.change24h ?? 0))
        .slice(0, 5),
    [assets],
  );
  const losers = useMemo(
    () =>
      [...assets]
        .filter((a) => a.quote?.change24h != null && (a.quote?.marketCap ?? 0) > 1e8)
        .sort((a, b) => (a.quote!.change24h ?? 0) - (b.quote!.change24h ?? 0))
        .slice(0, 5),
    [assets],
  );
  const watchAssets = useMemo(() => assets.filter((a) => favoriteIds.has(a.id)).slice(0, 6), [assets, favoriteIds]);
  const heatmapAssets = useMemo(
    () => [...assets].sort((a, b) => (b.quote?.marketCap ?? 0) - (a.quote?.marketCap ?? 0)).slice(0, 30),
    [assets],
  );
  const upcoming = useMemo(
    () =>
      (events.data ?? [])
        .filter((e) => new Date(e.scheduledAt).getTime() > Date.now() - 3600_000)
        .slice(0, 5),
    [events.data],
  );

  const g = glob.data;

  // Actif vedette de l'accueil : l'actif le plus capitalisé (Bitcoin en pratique),
  // ou celui dont la page est ouverte. Jamais de valeur inventée : si le
  // catalogue n'a pas encore répondu, la carte affiche un squelette.
  const featured = useMemo(() => {
    const sorted = [...assets].sort((a, b) => (b.quote?.marketCap ?? 0) - (a.quote?.marketCap ?? 0));
    return sorted[0];
  }, [assets]);
  const featuredCandles = useCandles(featured?.id, '24H');
  const globalSeries = useMemo(() => {
    const base = g?.totalMarketCap;
    if (!base) return undefined;
    const spark = featuredCandles.data?.candles;
    if (!spark || spark.length === 0) return undefined;
    // Le marché total suit la vedette à l'échelle : la courbe est une forme
    // normalisée du réel, jamais une série de valeurs affichées comme telles.
    const ratios = spark.map((c) => c.close / (spark[spark.length - 1]?.close || 1));
    return ratios.map((r) => base * r);
  }, [g?.totalMarketCap, featuredCandles.data]);

  const widgetContent: Record<WidgetId, JSX.Element> = {
    kpis: (
      <div className="grid grid--kpi" key="kpis">
        <Kpi
          label={t('dash.totalMarketCap')}
          value={g?.totalMarketCap != null ? formatCurrency(g.totalMarketCap, { locale: dateLocale, compact: true }) : null}
          delta={g?.marketCapChange24h ?? null}
          provenance={glob.provenance}
          demo={glob.demo}
          loading={glob.loading}
          unavailable={Boolean(glob.error)}
        />
        <Kpi
          label={t('dash.volume24h')}
          value={g?.totalVolume24h != null ? formatCurrency(g.totalVolume24h, { locale: dateLocale, compact: true }) : null}
          provenance={glob.provenance}
          demo={glob.demo}
          loading={glob.loading}
          unavailable={Boolean(glob.error)}
        />
        <Kpi
          label={t('dash.btcDominance')}
          value={g?.btcDominance != null ? `${g.btcDominance.toFixed(1)}%` : null}
          progress={g?.btcDominance ?? null}
          provenance={glob.provenance}
          demo={glob.demo}
          loading={glob.loading}
          unavailable={Boolean(glob.error)}
        />
        <Kpi
          label={t('dash.ethDominance')}
          value={g?.ethDominance != null ? `${g.ethDominance.toFixed(1)}%` : null}
          progress={g?.ethDominance ?? null}
          provenance={glob.provenance}
          demo={glob.demo}
          loading={glob.loading}
          unavailable={Boolean(glob.error)}
        />
        <Kpi
          label={t('dash.assetsTracked')}
          value={g?.assetsTracked != null ? formatCompactNumber(g.assetsTracked, dateLocale) : null}
          provenance={glob.provenance}
          demo={glob.demo}
          loading={glob.loading}
          unavailable={Boolean(glob.error)}
        />
      </div>
    ),
    marketMood: (
      <Card key="marketMood">
        <CardHead title={t('dash.fearGreed')} icon={<Flame size={15} />} action={<ProvenanceTag provenance={glob.provenance} demo={glob.demo} compact />} />
        {g?.fearGreed ? (
          <div className="stack" style={{ gap: 10 }}>
            <div className="row" style={{ alignItems: 'baseline', gap: 8 }}>
              <span className="mono" style={{ fontSize: 32, fontWeight: 600 }}>
                {g.fearGreed.value}
              </span>
              <span className="dim" style={{ fontSize: 12 }}>
                {g.fearGreed.classification}
              </span>
              <span className="spacer" />
              <span className="faint" style={{ fontSize: 11 }}>
                {formatRelative(g.fearGreed.at, dateLocale)}
              </span>
            </div>
            <div className="risk-meter" aria-hidden>
              <span style={{ width: `${g.fearGreed.value}%`, background: 'linear-gradient(90deg, var(--danger), var(--warn), var(--emerald))' }} />
            </div>
            <div className="row faint" style={{ fontSize: 10.5, justifyContent: 'space-between' }}>
              <span>{t('dash.fearExtreme')}</span>
              <span>{t('dash.fearNeutral')}</span>
              <span>{t('dash.fearGreedExtreme')}</span>
            </div>
          </div>
        ) : (
          <EmptyState title={t('common.unavailable')} description={t('marketing.fearGreedUnavailable')} icon={<Flame size={20} />} />
        )}
      </Card>
    ),
    movers: (
      <div className="grid grid--2" key="movers">
        <Card>
          <CardHead title={t('dash.topGainers')} icon={<ArrowUpRight size={15} />} action={<Link to="/markets" className="faint" style={{ fontSize: 11.5 }}>{t('common.viewAll')}</Link>} />
          <MoversList items={gainers} loading={catalog.loading} />
        </Card>
        <Card>
          <CardHead title={t('dash.topLosers')} icon={<ArrowDownRight size={15} />} action={<Link to="/markets" className="faint" style={{ fontSize: 11.5 }}>{t('common.viewAll')}</Link>} />
          <MoversList items={losers} loading={catalog.loading} />
        </Card>
      </div>
    ),
    heatmap: (
      <Card key="heatmap">
        <CardHead
          title={t('dash.heatmap')}
          icon={<LayoutDashboard size={15} />}
          sub={`${t('dash.activity')} · 24h`}
          action={<Link to="/map" className="faint" style={{ fontSize: 11.5 }}>{t('common.viewMore')}</Link>}
        />
        {catalog.loading ? (
          <Skeleton height={130} />
        ) : (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(78px, 1fr))', gap: 5 }}>
            {heatmapAssets.map((a) => {
              const change = a.quote?.change24h ?? 0;
              const intensity = Math.min(1, Math.abs(change) / 9);
              const bg = change >= 0 ? `rgba(32,214,154,${0.12 + intensity * 0.55})` : `rgba(255,77,94,${0.12 + intensity * 0.55})`;
              return (
                <Link
                  key={a.id}
                  to={`/coins/${encodeURIComponent(a.id)}`}
                  title={`${a.name} ${formatPercent(change, dateLocale)}`}
                  style={{
                    background: bg,
                    border: '1px solid var(--line-soft)',
                    borderRadius: 8,
                    padding: '8px 6px',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 2,
                    minHeight: 54,
                    transition: 'transform 160ms',
                  }}
                >
                  <span style={{ fontSize: 11, fontWeight: 700, letterSpacing: '0.02em' }}>{a.symbol}</span>
                  <span className="mono" style={{ fontSize: 10.5, opacity: 0.86 }}>{formatPercent(change, dateLocale, 1)}</span>
                </Link>
              );
            })}
          </div>
        )}
      </Card>
    ),
    news: (
      <Card key="news">
        <CardHead
          title={t('dash.news')}
          icon={<Newspaper size={15} />}
          action={<Link to="/news" className="faint" style={{ fontSize: 11.5 }}>{t('common.viewAll')}</Link>}
        />
        {news.loading ? (
          <div className="stack" style={{ gap: 10 }}>
            <Skeleton height={38} />
            <Skeleton height={38} />
            <Skeleton height={38} />
          </div>
        ) : (news.data ?? []).length === 0 ? (
          <EmptyState title={t('common.noResults')} description={t('error.offline')} icon={<Newspaper size={20} />} />
        ) : (
          <ul className="stack" style={{ gap: 2 }}>
            {(news.data ?? []).slice(0, 5).map((item) => (
              <li key={item.id}>
                <a
                  href={item.url}
                  target="_blank"
                  rel="noopener noreferrer nofollow"
                  style={{ display: 'block', padding: '9px 8px', borderRadius: 8, margin: '0 -8px' }}
                  className="card--hover"
                >
                  <div style={{ fontSize: 12.8, lineHeight: 1.45, fontWeight: 500 }}>{item.title}</div>
                  <div className="row faint" style={{ fontSize: 10.5, marginTop: 3, gap: 8 }}>
                    <span>{item.source}</span>
                    <span>·</span>
                    <span>{formatRelative(item.publishedAt, dateLocale)}</span>
                    {news.demo ? <Badge tone="demo">DEMO</Badge> : null}
                  </div>
                </a>
              </li>
            ))}
          </ul>
        )}
      </Card>
    ),
    portfolio: (
      <Card key="portfolio">
        <CardHead
          title={t('dash.portfolio')}
          icon={<Wallet size={15} />}
          action={
            <Link to="/portfolio" className="faint" style={{ fontSize: 11.5 }}>
              {t('common.viewMore')}
            </Link>
          }
        />
        {!user ? (
          <EmptyState
            title={t('portfolio.subtitle')}
            description={t('marketing.portfolioSignIn')}
            icon={<Wallet size={20} />}
            action={<Button size="sm" variant="primary" onClick={() => navigate('/auth')}>{t('common.signIn')}</Button>}
          />
        ) : !firstPortfolio ? (
          <EmptyState
            title={t('portfolio.noPositions')}
            description={t('marketing.firstPortfolio')}
            icon={<PieChart size={20} />}
            action={<Button size="sm" variant="primary" onClick={() => navigate('/portfolio')}>{t('portfolio.newPortfolio')}</Button>}
          />
        ) : portfolio.data ? (
          <div className="stack" style={{ gap: 10 }}>
            <div className="row" style={{ alignItems: 'baseline' }}>
              <span className="mono" style={{ fontSize: 22, fontWeight: 600 }}>
                {formatCurrency(portfolio.data.totalValue, { locale: dateLocale })}
              </span>
              <span className="spacer" />
              <span className={portfolio.data.pnl >= 0 ? 'up num' : 'down num'} style={{ fontSize: 12.5 }}>
                {formatPercent(portfolio.data.pnlPct, dateLocale)}
              </span>
            </div>
            <Badge tone="demo">{t('common.simulationMode')}</Badge>
            <div className="stack" style={{ gap: 6 }}>
              {portfolio.data.positions.slice(0, 4).map((p) => (
                <div key={p.assetId} className="row" style={{ fontSize: 12 }}>
                  <span style={{ fontWeight: 500 }}>{p.symbol}</span>
                  <span className="faint mono" style={{ fontSize: 10.5 }}>{p.quantity.toPrecision(4)}</span>
                  <span className="spacer" />
                  {p.value != null ? <span className="mono">{formatCurrency(p.value, { locale: dateLocale })}</span> : <span className="faint">—</span>}
                  <span className={p.pnlPct != null && p.pnlPct >= 0 ? 'up num' : 'down num'} style={{ fontSize: 11, minWidth: 52, textAlign: 'right' }}>
                    {formatPercent(p.pnlPct, dateLocale, 1)}
                  </span>
                </div>
              ))}
            </div>
          </div>
        ) : (
          <Skeleton height={60} />
        )}
      </Card>
    ),
    watchlist: (
      <Card key="watchlist">
        <CardHead title={t('markets.favorites')} icon={<Trophy size={15} />} action={<Link to="/coins" className="faint" style={{ fontSize: 11.5 }}>{t('nav.coins')}</Link>} />
        {!user ? (
          <EmptyState title={t('markets.addFavorite')} description={t('marketing.watchlistSignIn')} icon={<Trophy size={20} />} />
        ) : watchAssets.length === 0 ? (
          <EmptyState title={t('markets.favorites')} description={t('markets.addFavorite')} icon={<Trophy size={20} />} />
        ) : (
          <div className="stack" style={{ gap: 4 }}>
            {watchAssets.map((a) => (
              <Link key={a.id} to={`/coins/${a.id}`} className="row" style={{ padding: '6px 0', fontSize: 12.5 }}>
                <AssetLogo asset={a} size="sm" />
                <span style={{ fontWeight: 500 }}>{a.symbol}</span>
                <span className="spacer" />
                <PriceCell value={a.quote?.price} />
                <span style={{ minWidth: 62, textAlign: 'right' }}>
                  <ChangeText value={a.quote?.change24h} digits={1} />
                </span>
              </Link>
            ))}
          </div>
        )}
      </Card>
    ),
    radar: (
      <Card key="radar">
        <CardHead title={t('dash.alerts')} icon={<Bell size={15} />} action={<Link to="/radar" className="faint" style={{ fontSize: 11.5 }}>{t('nav.radar')}</Link>} />
        {!user ? (
          <EmptyState title={t('radar.myAlerts')} description={t('marketing.alertsSignIn')} icon={<Bell size={20} />} />
        ) : (alerts.data ?? []).length === 0 ? (
          <EmptyState title={t('radar.noAlerts')} description={t('radar.notAdvice')} icon={<Bell size={20} />} />
        ) : (
          <div className="stack" style={{ gap: 6 }}>
            {(alerts.data ?? []).slice(0, 4).map((a) => (
              <div key={a.id} className="row" style={{ fontSize: 12 }}>
                <Badge tone="accent">{a.kind.replace(/_/g, ' ')}</Badge>
                <span className="mono">{a.assetId ?? '—'}</span>
                <span className="spacer" />
                <span className="mono faint">{a.threshold}</span>
              </div>
            ))}
          </div>
        )}
        {radar.data && radar.data.length > 0 ? (
          <div className="card__foot">
            <Link to="/radar" className="row" style={{ gap: 6 }}>
              <span className="dot dot--live" /> {radar.data.length} {t('nav.signals').toLowerCase()} — {t('common.viewMore')}
            </Link>
          </div>
        ) : null}
      </Card>
    ),
    calendar: (
      <Card key="calendar">
        <CardHead title={t('dash.calendar')} icon={<CalendarClock size={15} />} action={<Link to="/calendar" className="faint" style={{ fontSize: 11.5 }}>{t('common.viewAll')}</Link>} />
        {events.loading ? (
          <Skeleton height={70} />
        ) : upcoming.length === 0 ? (
          <EmptyState title={t('common.noResults')} icon={<CalendarClock size={20} />} />
        ) : (
          <div className="stack" style={{ gap: 8 }}>
            {upcoming.map((e) => (
              <div key={e.id} className="row" style={{ fontSize: 12, alignItems: 'flex-start' }}>
                <span style={{ width: 6, height: 6, borderRadius: 99, marginTop: 6, background: e.importance === 'high' ? 'var(--danger)' : e.importance === 'medium' ? 'var(--warn)' : 'var(--text-faint)', flex: 'none' }} />
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ lineHeight: 1.4 }}>{e.title}</div>
                  <div className="faint" style={{ fontSize: 10.5 }}>
                    {e.countryCode} · {formatDateTime(e.scheduledAt, dateLocale)}
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </Card>
    ),
  };

  /**
   * Accueil — centre de contrôle.
   * Organisation demandée : synthèse du marché en haut, puis grand graphique
   * au centre avec la vedette et les mouvements, puis portefeuille, radar,
   * actualités et événements. Sections séparées par des filets plutôt que par
   * des cartes empilées.
   */
  const homeView = (
    <div className="pv-home">
      {/* ── 1. Synthèse du marché ──────────────────────────────────────────── */}
      <section className="pv-home__synthese" aria-label={t('dash.totalMarketCap')}>
        <div className="pv-home__synthese-head">
          <span className="pv-home__label">
            {t('dash.totalMarketCap')}
            <span className="pv-home__info" title={t('brand.pitch')} aria-hidden>i</span>
          </span>
          <ProvenanceTag provenance={glob.provenance} demo={glob.demo} compact />
        </div>
        <div className="pv-home__synthese-body">
          <div className="pv-home__main">
            <div className="pv-home__value">
              {glob.loading && !g ? (
                <Skeleton height={42} width="70%" />
              ) : g?.totalMarketCap != null ? (
                formatCurrency(g.totalMarketCap, { locale: dateLocale, compact: true })
              ) : (
                <span className="faint" style={{ fontSize: 16, fontWeight: 400 }}>
                  {glob.error ? t('common.unavailable') : '—'}
                </span>
              )}
            </div>
            {g?.marketCapChange24h != null ? (
              <span className={`pv-home__delta${g.marketCapChange24h < 0 ? ' is-down' : ''}`}>
                {g.marketCapChange24h >= 0 ? <ArrowUpRight size={15} /> : <ArrowDownRight size={15} />}
                {formatPercent(g.marketCapChange24h, dateLocale)}
                <span className="pv-home__delta-note">24h</span>
              </span>
            ) : null}
            <div className="pv-home__figure-row">
              <Metric
                size="sm"
                label={t('dash.volume24h')}
                value={g?.totalVolume24h != null ? formatCurrency(g.totalVolume24h, { locale: dateLocale, compact: true }) : '—'}
              />
              <Metric
                size="sm"
                label={t('dash.btcDominance')}
                value={g?.btcDominance != null ? `${g.btcDominance.toFixed(1)}%` : '—'}
              />
              <Metric
                size="sm"
                label={t('dash.assetsTracked')}
                value={g?.assetsTracked != null ? formatCompactNumber(g.assetsTracked, dateLocale) : '—'}
              />
            </div>
          </div>
          <div className="pv-home__chart">
            {globalSeries ? (
              <Sparkline candles={globalSeries} width={640} height={168} strokeWidth={2} positive={(g?.marketCapChange24h ?? 0) >= 0} />
            ) : (
              <Skeleton height={150} />
            )}
          </div>
        </div>
      </section>

      {/* ── 2. Accès rapides ──────────────────────────────────────────────── */}
      <nav className="pv-home__actions" aria-label={t('nav.explore')}>
        {[
          { to: '/markets', label: t('nav.markets'), icon: <TrendingUp size={18} /> },
          { to: '/coins', label: t('nav.coins'), icon: <Search size={18} /> },
          { to: '/news', label: t('nav.news'), icon: <Newspaper size={18} /> },
          { to: '/radar', label: t('nav.radar'), icon: <Bell size={18} /> },
        ].map((a) => (
          <Link key={a.to} to={a.to} className="pv-home__action">
            <span aria-hidden>{a.icon}</span>
            <span>{a.label}</span>
          </Link>
        ))}
      </nav>

      {/* ── 3. Centre : grands graphiques + mouvements ─────────────────────── */}
      <div className="pv-grid pv-grid--sidebar">
        <div className="pv-home__col">
          <Section
            title={t('dash.marketChart')}
            subtitle={t('dash.marketChartSub')}
            divider={false}
            action={<SectionLink to="/charts">{t('charts.fullscreen')}</SectionLink>}
          >
            <Panel flush>
              {globalSeries ? (
                <Sparkline
                  candles={globalSeries}
                  width={900}
                  height={mobileChart ? 200 : 300}
                  strokeWidth={2.1}
                  positive={(g?.marketCapChange24h ?? 0) >= 0}
                />
              ) : (
                <Skeleton height={220} />
              )}
            </Panel>
          </Section>

          <Section title={t('markets.movements')} subtitle={t('markets.movementsNote')} action={<SectionLink to="/markets">{t('common.viewAll')}</SectionLink>}>
            <div className="pv-home__movers">
              <div>
                <div className="pv-home__movers-title pv-up">
                  <ArrowUpRight size={13} /> {t('dash.topGainers')}
                </div>
                <div className="pv-list">
                  {gainers.slice(0, 5).map((a) => (
                    <Link key={a.id} to={`/coins/${encodeURIComponent(a.id)}`} className="pv-list__row">
                      <AssetLogo asset={a} size="sm" />
                      <span className="pv-list__id">
                        <span className="pv-list__name">{a.name}</span>
                        <span className="pv-list__sub">{a.symbol}</span>
                      </span>
                      <span className="pv-list__change">{formatPercent(a.quote?.change24h, dateLocale)}</span>
                    </Link>
                  ))}
                </div>
              </div>
              <div>
                <div className="pv-home__movers-title pv-down">
                  <ArrowDownRight size={13} /> {t('dash.topLosers')}
                </div>
                <div className="pv-list">
                  {losers.slice(0, 5).map((a) => (
                    <Link key={a.id} to={`/coins/${encodeURIComponent(a.id)}`} className="pv-list__row">
                      <AssetLogo asset={a} size="sm" />
                      <span className="pv-list__id">
                        <span className="pv-list__name">{a.name}</span>
                        <span className="pv-list__sub">{a.symbol}</span>
                      </span>
                      <span className="pv-list__change is-down">{formatPercent(a.quote?.change24h, dateLocale)}</span>
                    </Link>
                  ))}
                </div>
              </div>
            </div>
          </Section>
        </div>

        <aside className="pv-home__col">
          {/* Favoris */}
          <Section
            title={t('markets.favorites')}
            action={<SectionLink to="/markets?preset=favorites">{t('common.viewAll')}</SectionLink>}
            divider={false}
          >
            {watchAssets.length === 0 ? (
              <p className="pv-home__empty">
                {user ? t('markets.addFavorite') : t('marketing.watchlistSignIn')}{' '}
                {!user ? <Link to="/auth" className="pv-link">{t('common.signIn')}</Link> : null}
              </p>
            ) : (
              <div className="pv-list">
                {watchAssets.map((a) => (
                  <Link key={a.id} to={`/coins/${encodeURIComponent(a.id)}`} className="pv-list__row">
                    <AssetLogo asset={a} size="sm" />
                    <span className="pv-list__id">
                      <span className="pv-list__name">{a.name}</span>
                      <span className="pv-list__sub">{a.symbol}</span>
                    </span>
                    <span className="pv-list__value">
                      {a.quote?.price != null ? formatCurrency(a.quote.price, { locale: dateLocale }) : '—'}
                    </span>
                    <span className={`pv-list__change${(a.quote?.change24h ?? 0) < 0 ? ' is-down' : ''}`}>
                      {a.quote?.change24h == null ? '—' : formatPercent(a.quote.change24h, dateLocale)}
                    </span>
                  </Link>
                ))}
              </div>
            )}
          </Section>

          {/* Portefeuille virtuel */}
          <Section title={t('dash.portfolio')} action={<SectionLink to="/portfolio">{t('common.viewMore')}</SectionLink>}>
            {!user ? (
              <p className="pv-home__empty">
                {t('marketing.portfolioSignIn')}{' '}
                <Link to="/auth" className="pv-link">{t('common.signIn')}</Link>
              </p>
            ) : portfolio.data ? (
              <div className="pv-home__wallet">
                <Metric
                  size="lg"
                  label={t('portfolio.totalValue')}
                  value={formatCurrency(portfolio.data.totalValue, { locale: dateLocale })}
                  delta={<ChangeText value={portfolio.data.pnlPct} digits={2} />}
                  hint={t('common.simulationMode')}
                />
                <div className="pv-list">
                  {portfolio.data.positions.slice(0, 4).map((pos) => (
                    <div key={pos.assetId} className="pv-list__row">
                      <span className="pv-list__id">
                        <span className="pv-list__name">{pos.symbol}</span>
                        <span className="pv-list__sub">{pos.quantity.toPrecision(4)}</span>
                      </span>
                      <span className="pv-list__value">
                        {pos.value != null ? formatCurrency(pos.value, { locale: dateLocale }) : '—'}
                      </span>
                      <span className={`pv-list__change${(pos.pnlPct ?? 0) < 0 ? ' is-down' : ''}`}>
                        {formatPercent(pos.pnlPct, dateLocale, 1)}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            ) : (
              <Skeleton height={90} />
            )}
          </Section>

          {/* Radar */}
          <Section title={t('nav.radar')} action={<SectionLink to="/radar">{t('common.viewMore')}</SectionLink>}>
            {(radar.data ?? []).length === 0 ? (
              <p className="pv-home__empty">{t('radar.noAnomaly')}</p>
            ) : (
              <div className="pv-list">
                {(radar.data ?? []).slice(0, 4).map((sig) => (
                  <Link key={sig.id} to="/radar" className="pv-list__row">
                    <span className="pv-home__signal-dot" aria-hidden />
                    <span className="pv-list__id">
                      <span className="pv-list__name">{sig.assetSymbol}</span>
                      <span className="pv-list__sub">{sig.window}</span>
                    </span>
                    <span className="pv-list__sub">{sig.provenance.source}</span>
                  </Link>
                ))}
              </div>
            )}
          </Section>
        </aside>
      </div>

      {/* ── 4. Actualités ─────────────────────────────────────────────────── */}
      <Section
        title={t('dash.news')}
        action={<SectionLink to="/news">{t('common.viewAll')}</SectionLink>}
      >
        {(news.data ?? []).length === 0 ? (
          <p className="pv-home__empty">{news.loading ? t('common.loading') : t('common.noResults')}</p>
        ) : (
          <div className="pv-home__news">
            {(news.data ?? []).slice(0, 4).map((item, index) => (
              <a
                key={item.id}
                href={item.url}
                target="_blank"
                rel="noopener noreferrer nofollow"
                className={`pv-home__news-item${index === 0 ? ' is-lead' : ''}`}
              >
                <span className="pv-home__news-source">
                  {item.source} · {formatRelative(item.publishedAt, dateLocale)}
                </span>
                <span className="pv-home__news-title">{item.title}</span>
              </a>
            ))}
          </div>
        )}
      </Section>

      {/* ── 5. Événements économiques ─────────────────────────────────────── */}
      <Section
        title={t('dash.calendar')}
        action={<SectionLink to="/calendar">{t('common.viewAll')}</SectionLink>}
      >
        {upcoming.length === 0 ? (
          <p className="pv-home__empty">{t('common.noResults')}</p>
        ) : (
          <div className="pv-list">
            {upcoming.map((e) => (
              <div key={e.id} className="pv-list__row">
                <span
                  className="pv-home__event-dot"
                  data-importance={e.importance}
                  aria-hidden
                />
                <span className="pv-list__id">
                  <span className="pv-list__name">{e.title}</span>
                  <span className="pv-list__sub">
                    {e.countryCode} · {formatDateTime(e.scheduledAt, dateLocale)}
                  </span>
                </span>
              </div>
            ))}
          </div>
        )}
      </Section>

      <p className="pv-home__disclaimer">{t('disclaimer.short')}</p>
    </div>
  );

  return (
    <div>
      {/*
        Sur mobile, la maquette ne montre aucun en-tête de page : l'écran
        commence directement par la carte marché. Le titre reste présent pour
        l'accessibilité (h1 masqué visuellement) et réapparaît en grand à partir
        de la tablette, où la sidebar remplace la barre d'onglets.
      */}
      <h1 className="sr-only">{t('nav.dashboard')}</h1>
      <div className="page-head page-head--desktop">
        <div>
          <span className="eyebrow">{t('brand.slogan')}</span>
          <h1 style={{ marginTop: 6 }}>{t('nav.dashboard')}</h1>
          <p className="page-head__sub">
            {t('brand.pitch')} {t('disclaimer.short')}
          </p>
        </div>
        <div className="page-head__actions">
          <Segmented
            value={view}
            onChange={changeView}
            label={t('dash.widgets')}
            options={[
              { id: 'app', label: t('nav.home') },
              { id: 'widgets', label: t('dash.widgets') },
            ]}
          />
          {view === 'widgets' ? (
            <>
              <Button variant={editing ? 'primary' : 'secondary'} size="sm" icon={editing ? <Check size={14} /> : <Settings2 size={14} />} onClick={() => setEditing((v) => !v)}>
                {editing ? t('dash.saveLayout') : t('dash.customize')}
              </Button>
              <Button variant="ghost" size="sm" icon={<RotateCcw size={14} />} onClick={() => persist({ order: DEFAULT_ORDER, hidden: [] })}>
                {t('common.reset')}
              </Button>
            </>
          ) : (
            <Button variant="secondary" size="sm" icon={<Settings2 size={14} />} onClick={() => {
              changeView('widgets');
              setEditing(true);
            }}>
              {t('dash.customize')}
            </Button>
          )}
        </div>
      </div>
      <div className="page-head__actions page-head__actions--mobile">
        <Segmented
          value={view}
          onChange={changeView}
          label={t('dash.widgets')}
          options={[
            { id: 'app', label: t('nav.home') },
            { id: 'widgets', label: t('dash.widgets') },
          ]}
        />
        <Button variant="ghost" size="sm" icon={<Settings2 size={14} />} onClick={() => { changeView('widgets'); setEditing(true); }}>
          {t('dash.customize')}
        </Button>
      </div>
      {justSaved ? (
        <div className="alert alert--success" style={{ marginBottom: 14 }} role="status">
          <Check size={14} /> {t('dash.layoutSaved')}
        </div>
      ) : null}

      {editing ? (
        <Card style={{ marginBottom: 16 }}>
          <CardHead title={t('dash.widgets')} sub={t('dash.layoutHelp')} />
          <div className="stack" style={{ gap: 6 }}>
            {layout.order.map((id, index) => {
              const hidden = layout.hidden.includes(id);
              return (
                <div
                  key={id}
                  className="row"
                  draggable
                  onDragStart={() => setDragId(id)}
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={() => onDrop(id)}
                  style={{
                    gap: 8,
                    padding: '7px 10px',
                    borderRadius: 8,
                    background: dragId === id ? 'var(--accent-soft)' : 'var(--surface-2)',
                    border: '1px solid var(--line-soft)',
                    cursor: 'grab',
                    opacity: hidden ? 0.55 : 1,
                  }}
                >
                  <GripVertical size={14} className="faint" />
                  <span style={{ flex: 1, fontSize: 12.5 }}>{WIDGET_LABELS[id]}</span>
                  <Button size="sm" variant="ghost" onClick={() => move(id, -1)} disabled={index === 0} aria-label={t('dash.moveUp')}>
                    ↑
                  </Button>
                  <Button size="sm" variant="ghost" onClick={() => move(id, 1)} disabled={index === layout.order.length - 1} aria-label={t('dash.moveDown')}>
                    ↓
                  </Button>
                  <Button
                    size="sm"
                    variant={hidden ? 'ghost' : 'secondary'}
                    icon={hidden ? <EyeOff size={13} /> : <Eye size={13} />}
                    onClick={() => toggleHidden(id)}
                    aria-pressed={!hidden}
                  >
                    {hidden ? 'Hidden' : 'Shown'}
                  </Button>
                </div>
              );
            })}
          </div>
          <div className="modal__actions">
            <Button
              variant="primary"
              size="sm"
              onClick={() => {
                setEditing(false);
                setJustSaved(true);
                setTimeout(() => setJustSaved(false), 2600);
              }}
            >
              {t('dash.saveLayout')}
            </Button>
          </div>
        </Card>
      ) : null}

      {view === 'app' ? (
        homeView
      ) : (
        <>
          {glob.error ? <ErrorState message={glob.error.message} onRetry={glob.refetch} /> : null}

          {catalog.error && !catalog.data ? (
            <ErrorState message={catalog.error.message} onRetry={catalog.refetch} />
          ) : (
            <div className="stack" style={{ gap: 14 }}>
              {layout.order
                .filter((id) => !layout.hidden.includes(id))
                .map((id) => (
                  <section
                    key={id}
                    aria-label={WIDGET_LABELS[id]}
                    draggable={editing}
                    onDragStart={() => setDragId(id)}
                    onDragOver={(e) => editing && e.preventDefault()}
                    onDrop={() => editing && onDrop(id)}
                    className="anim-fade-up"
                  >
                    {widgetContent[id]}
                  </section>
                ))}
            </div>
          )}
        </>
      )}
    </div>
  );
}

function Kpi({
  label,
  value,
  delta,
  progress,
  provenance,
  demo,
  loading,
  unavailable,
}: {
  label: string;
  value: string | null;
  delta?: number | null;
  progress?: number | null;
  provenance?: import('@arev/shared').Provenance;
  demo?: boolean;
  loading?: boolean;
  /** Vrai si la requête a échoué : on affiche « indisponible », jamais 0. */
  unavailable?: boolean;
}) {
  const { dateLocale } = usePrefs();
  return (
    <Card className="kpi">
      <span className="kpi__label">{label}</span>
      {loading && !value ? (
        <Skeleton height={26} width="70%" />
      ) : (
        <span className="kpi__value">
          {value ?? (
            <span className="faint" style={{ fontSize: 12, fontWeight: 400 }}>
              {unavailable ? 'Indisponible' : '—'}
            </span>
          )}
          {delta != null ? <ChangeText value={delta} digits={2} /> : null}
        </span>
      )}
      {progress != null ? (
        <div className="risk-meter" style={{ marginTop: 4 }} aria-hidden>
          <span style={{ width: `${Math.min(100, progress)}%`, background: 'var(--accent)' }} />
        </div>
      ) : null}
      <div style={{ marginTop: 4 }}>
        <ProvenanceTag provenance={provenance} demo={demo} compact />
      </div>
    </Card>
  );
}

function MoversList({ items, loading }: { items: AssetWithQuote[]; loading: boolean }) {
  const { t } = usePrefs();
  if (loading && items.length === 0) {
    return (
      <div className="stack" style={{ gap: 8 }}>
        {[0, 1, 2, 3, 4].map((i) => (
          <Skeleton key={i} height={30} />
        ))}
      </div>
    );
  }
  if (items.length === 0) return <EmptyState title={t('common.noData')} />;
  return (
    <ul className="stack" style={{ gap: 2 }}>
      {items.map((a) => (
        <li key={a.id}>
          <Link to={`/coins/${a.id}`} className="row" style={{ padding: '5px 0', fontSize: 12.5 }}>
            <AssetLogo asset={a} size="sm" />
            <span style={{ fontWeight: 500 }}>{a.symbol}</span>
            <span className="faint truncate" style={{ fontSize: 11, maxWidth: 90 }}>{a.name}</span>
            <span className="spacer" />
            <span className="mono faint" style={{ fontSize: 11 }}>
              <MarketCapCell value={a.quote?.marketCap} />
            </span>
            <span style={{ minWidth: 66, textAlign: 'right' }}>
              <ChangeText value={a.quote?.change24h} digits={2} />
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
}

/**
 * Panneau « palmarès » : trois lignes, variation en pastille, lien vers la liste
 * complète. Utilisé en paires hausses/baisses sur l'accueil.
 */
function MoversPanel({
  title,
  direction,
  items,
  href,
  loading,
}: {
  title: string;
  direction: 'up' | 'down';
  items: { id: string; name: string; symbol: string; logo: ReactNode; change: number | null | undefined; price: number | null | undefined }[];
  href: string;
  loading: boolean;
}) {
  const { t, dateLocale } = usePrefs();
  return (
    <section className="home-panel" aria-label={title}>
      <div className={`home-panel__head home-panel__head--${direction}`}>
        {direction === 'up' ? <ArrowUpRight size={15} /> : <ArrowDownRight size={15} />}
        <span>{title}</span>
      </div>
      {loading && items.length === 0 ? (
        <div className="stack" style={{ gap: 8, padding: '4px 14px 12px' }}>
          <Skeleton height={30} />
          <Skeleton height={30} />
          <Skeleton height={30} />
        </div>
      ) : items.length === 0 ? (
        <EmptyState title={t('common.noData')} />
      ) : (
        <ul>
          {items.map((a) => (
            <li key={a.id}>
              <Link to={`/coins/${encodeURIComponent(a.id)}`} className="home-row">
                {a.logo}
                <span className="home-row__name truncate">
                  {a.name}
                  <span className="home-row__sym" style={{ display: 'block' }}>
                    {a.symbol}
                  </span>
                </span>
                <span className={`home-row__change${(a.change ?? 0) < 0 ? ' is-down' : ''}`}>
                  {a.change == null ? '—' : formatPercent(a.change, dateLocale)}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
      <div className="home-panel__foot">
        <Link to={href}>
          {t('common.viewMore')} <ArrowRight size={12} />
        </Link>
      </div>
    </section>
  );
}

/**
 * Vignette d'actualité. On n'affiche une image que si la source en fournit une
 * réellement (`imageUrl`) ; sinon, une illustration de marque explicitement
 * décorative, jamais présentée comme la photo de l'article.
 */
function NewsThumb({ item, index }: { item: NewsItem; index: number }) {
  const [broken, setBroken] = useState(false);
  const showReal = Boolean(item.imageUrl) && !broken;
  return (
    <img
      className="home-news-item__thumb"
      src={showReal ? (item.imageUrl as string) : index === 0 ? '/news-bitcoin.jpg' : '/hero-mountains.jpg'}
      alt=""
      loading="lazy"
      decoding="async"
      onError={() => setBroken(true)}
    />
  );
}
