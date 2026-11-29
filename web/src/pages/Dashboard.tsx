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
import { useAlerts, useCandles, useCatalog, useEvents, useGlobal, useNews, usePortfolio, usePortfolios, useRadar, invalidate } from '../lib/hooks';
import { AssetLogo, ChangeText, FavoriteButton, MarketCapCell, PriceCell, Sparkline, VolumeCell } from '../components/market';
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

  const homeView = (
    <div className="stack" style={{ gap: 14 }}>
      {/* ── Héros : capitalisation totale + courbe (carte unique, comme l'app) ── */}
      <section className="home-hero anim-fade-up" aria-label={t('dash.totalMarketCap')}>
        <div className="home-hero__head">
          <span className="home-hero__label">
            {t('dash.totalMarketCap')}
            <span className="home-hero__info" title={t('brand.pitch')} aria-hidden>i</span>
          </span>
          <ProvenanceTag provenance={glob.provenance} demo={glob.demo} compact />
        </div>
        <div className="home-hero__grid">
          <div>
            <div className="home-hero__value">
              {glob.loading && !g ? (
                <Skeleton height={40} width="72%" />
              ) : g?.totalMarketCap != null ? (
                formatCurrency(g.totalMarketCap, { locale: dateLocale, compact: true })
              ) : (
                <span className="faint" style={{ fontSize: 16, fontWeight: 400 }}>
                  {glob.error ? t('common.unavailable') : '—'}
                </span>
              )}
            </div>
            {g?.marketCapChange24h != null ? (
              <span className={`home-hero__delta${g.marketCapChange24h < 0 ? ' is-down' : ''}`}>
                {g.marketCapChange24h >= 0 ? <ArrowUpRight size={14} /> : <ArrowDownRight size={14} />}
                {formatPercent(g.marketCapChange24h, dateLocale)}
                <span style={{ opacity: 0.75, fontWeight: 500 }}>(24h)</span>
              </span>
            ) : null}
            <div className="home-hero__figures">
              <div className="home-hero__figure">
                <span className="home-hero__figure-label">{t('dash.volume24h')}</span>
                <span className="home-hero__figure-value">
                  {g?.totalVolume24h != null ? formatCurrency(g.totalVolume24h, { locale: dateLocale, compact: true }) : '—'}
                </span>
              </div>
              <div className="home-hero__figure">
                <span className="home-hero__figure-label">{t('dash.btcDominance')}</span>
                <span className="home-hero__figure-value">
                  {g?.btcDominance != null ? `${g.btcDominance.toFixed(1)}%` : '—'}
                </span>
              </div>
            </div>
          </div>
          <div className="home-hero__spark">
            {globalSeries ? (
              <Sparkline candles={globalSeries} width={520} height={130} strokeWidth={2} positive={(g?.marketCapChange24h ?? 0) >= 0} />
            ) : (
              <Skeleton height={104} />
            )}
          </div>
        </div>
      </section>

      {/* ── Tuiles d'action ────────────────────────────────────────────────── */}
      <nav className="home-tiles anim-fade-up" aria-label={t('nav.explore')}>
        {[
          { to: '/markets', label: t('nav.markets'), icon: <TrendingUp size={22} /> },
          { to: '/coins', label: t('nav.coins'), icon: <Search size={22} /> },
          { to: '/news', label: t('nav.news'), icon: <Newspaper size={22} /> },
        ].map((tile) => (
          <Link key={tile.to} to={tile.to} className="home-tile">
            <span className="home-tile__icon" aria-hidden>{tile.icon}</span>
            <span>{tile.label}</span>
          </Link>
        ))}
        <button
          type="button"
          className="home-tile home-tile--more"
          aria-expanded={moreOpen}
          onClick={() => setMoreOpen((v) => !v)}
        >
          <span className="home-tile__icon" aria-hidden><LayoutGrid size={22} /></span>
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
            {t('nav.more')}
            <ChevronDown size={13} style={{ transform: moreOpen ? 'rotate(180deg)' : 'none', transition: 'transform 200ms' }} />
          </span>
        </button>
      </nav>
      {moreOpen ? (
        <div className="home-more anim-fade-up">
          {[
            { to: '/charts', label: t('nav.charts') },
            { to: '/portfolio', label: t('nav.portfolio') },
            { to: '/radar', label: t('nav.radar') },
            { to: '/intelligence', label: t('nav.intelligence') },
            { to: '/map', label: t('nav.map') },
            { to: '/calendar', label: t('nav.calendar') },
            { to: '/compare', label: t('nav.compare') },
            { to: '/learn', label: t('nav.learn') },
            { to: '/settings', label: t('nav.settings') },
          ].map((item) => (
            <Link key={item.to} to={item.to} className="home-more__item">
              <ChevronRight size={14} />
              {item.label}
            </Link>
          ))}
        </div>
      ) : null}

      {/* ── Actif vedette ──────────────────────────────────────────────────── */}
      {featured ? (
        <section className="home-feature anim-fade-up" aria-label={featured.name}>
          <Link to={`/coins/${encodeURIComponent(featured.id)}`} className="home-feature__body">
            <span className="home-feature__logo">
              <AssetLogo asset={featured} size="lg" />
            </span>
            <div style={{ minWidth: 0 }}>
              <div className="home-feature__name">{featured.name}</div>
              <div className="home-feature__sym">{featured.symbol}</div>
              <div className="home-feature__price">
                {featured.quote?.price != null ? formatCurrency(featured.quote.price, { locale: dateLocale }) : '—'}
              </div>
              <div className="home-feature__change">
                <ChangeText value={featured.quote?.change24h} digits={2} arrow />
              </div>
            </div>
            <div className="home-feature__spark">
              <Sparkline
                candles={featuredCandles.data?.candles}
                width={260}
                height={62}
                strokeWidth={1.8}
                positive={(featured.quote?.change24h ?? 0) >= 0}
              />
            </div>
          </Link>
          <span className="home-feature__star">
            <FavoriteButton assetId={featured.id} symbol={featured.symbol} />
          </span>
        </section>
      ) : catalog.loading ? (
        <Skeleton height={96} />
      ) : null}

      {/* ── Portefeuille virtuel (aperçu) ─────────────────────────────────── */}
      {user ? (
        <section className="home-block anim-fade-up" aria-label={t('dash.portfolio')}>
          <div className="home-block__head">
            <h2>{t('dash.portfolio')}</h2>
            <Link to="/portfolio" className="home-block__link">
              {t('common.viewMore')} <ChevronRight size={13} />
            </Link>
          </div>
          {portfolio.data ? (
            <Link to="/portfolio" className="home-wallet">
              <div>
                <span className="home-wallet__label">{t('portfolio.totalValue')}</span>
                <span className="home-wallet__value">
                  {formatCurrency(portfolio.data.totalValue, { locale: dateLocale })}
                </span>
              </div>
              <span className={`home-wallet__pnl${portfolio.data.pnl >= 0 ? '' : ' is-down'}`}>
                {formatPercent(portfolio.data.pnlPct, dateLocale)}
              </span>
              <Badge tone="demo">{t('common.simulationMode')}</Badge>
            </Link>
          ) : (
            <Skeleton height={64} />
          )}
        </section>
      ) : null}

      {/* ── Palmarès : hausses / baisses ───────────────────────────────────── */}
      <div className="home-block__head anim-fade-up">
        <h2>{t('nav.markets')}</h2>
        <Link to="/markets" className="home-block__link">
          {t('common.viewAll')} <ChevronRight size={13} />
        </Link>
      </div>
      <div className="home-cols anim-fade-up">
        <MoversPanel
          title={t('dash.topGainers')}
          direction="up"
          items={gainers.slice(0, 3).map((a) => ({ id: a.id, name: a.name, symbol: a.symbol, logo: <AssetLogo asset={a} size="sm" />, change: a.quote?.change24h, price: a.quote?.price }))}
          href="/markets"
          loading={catalog.loading}
        />
        <MoversPanel
          title={t('dash.topLosers')}
          direction="down"
          items={losers.slice(0, 3).map((a) => ({ id: a.id, name: a.name, symbol: a.symbol, logo: <AssetLogo asset={a} size="sm" />, change: a.quote?.change24h, price: a.quote?.price }))}
          href="/markets"
          loading={catalog.loading}
        />
      </div>

      {/* ── Actualités ─────────────────────────────────────────────────────── */}
      <div className="home-block__head anim-fade-up">
        <h2>{t('dash.news')}</h2>
        <Link to="/news" className="home-block__link">
          {t('common.viewAll')} <ChevronRight size={13} />
        </Link>
      </div>
      <section className="home-panel anim-fade-up" aria-label={t('dash.news')}>
        {news.loading ? (
          <div style={{ padding: '4px 14px 10px' }}>
            <Skeleton height={56} />
          </div>
        ) : (news.data ?? []).length === 0 ? (
          <EmptyState title={t('common.noResults')} description={t('error.offline')} icon={<Newspaper size={20} />} />
        ) : (
          <ul>
            {(news.data ?? []).slice(0, 4).map((item, index) => (
              <li key={item.id}>
                <a href={item.url} target="_blank" rel="noopener noreferrer nofollow" className="home-news-item">
                  <NewsThumb item={item} index={index} />
                  <div style={{ minWidth: 0 }}>
                    <div className="home-news-item__title">{item.title}</div>
                    <div className="home-news-item__meta">
                      <Circle size={6} fill="currentColor" style={{ color: 'var(--accent)' }} />
                      <span>{item.source}</span>
                      <span>·</span>
                      <span>{formatRelative(item.publishedAt, dateLocale)}</span>
                      {news.demo ? <Badge tone="demo">DEMO</Badge> : null}
                    </div>
                  </div>
                </a>
              </li>
            ))}
          </ul>
        )}
      </section>

      <p className="faint" style={{ fontSize: 11, lineHeight: 1.5 }}>
        {t('disclaimer.short')}
      </p>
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
