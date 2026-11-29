/**
 * AREV — Marchés.
 * Écran conçu comme un terminal : bandeau de synthèse, présélections
 * (capitalisation, volume, hausses, baisses, nouveaux, stablecoins, favoris),
 * recherche, puis tableau professionnel sur grand écran et lignes compactes
 * tactiles sur téléphone. Les données proviennent du catalogue réel ; aucune
 * valeur n'est inventée.
 */
import { useEffect, useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Search, Star, TrendingDown, TrendingUp, X } from 'lucide-react';
import { formatCurrency, formatPercent, type AssetWithQuote } from '@arev/shared';
import { usePrefs, useWatchlist } from '../providers/app';
import { useCatalog, useGlobal } from '../lib/hooks';
import { AssetLogo, ChangeText, FavoriteButton } from '../components/market';
import { Badge, Button, EmptyState, ErrorState, ProvenanceTag, Skeleton } from '../components/ui';
import { DataTable, Metric, MetricRow, Periods, Section, Td, Th } from '../components/layout';

type SortKey = 'rank' | 'cap' | 'volume' | 'price' | 'change';
type Preset = 'all' | 'cap' | 'volume' | 'gainers' | 'losers' | 'new' | 'stable' | 'favorites';

const PRESETS: Preset[] = ['all', 'cap', 'volume', 'gainers', 'losers', 'new', 'stable', 'favorites'];

/** Symboles de stablecoins reconnus : sert uniquement à filtrer, pas à qualifier. */
const STABLE_RE = /^(USDT|USDC|DAI|FDUSD|TUSD|USDD|USDE|PYUSD|BUSD|USDS|FRAX|LUSD|GUSD|USD1)$/;

export default function MarketsPage() {
  const { t, dateLocale } = usePrefs();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const { ids, has } = useWatchlist();
  const glob = useGlobal();

  const [query, setQuery] = useState(params.get('q') ?? '');
  const [debounced, setDebounced] = useState(query);
  const [preset, setPreset] = useState<Preset>((params.get('preset') as Preset) ?? 'all');
  const [sort, setSort] = useState<SortKey>('cap');
  const [dir, setDir] = useState<'asc' | 'desc'>('desc');
  const [shown, setShown] = useState(50);

  useEffect(() => {
    const timer = setTimeout(() => setDebounced(query.trim()), 220);
    return () => clearTimeout(timer);
  }, [query]);

  const catalog = useCatalog(
    { q: debounced || undefined, sort, dir, page: 1, pageSize: 250 },
    60_000,
  );

  const items = catalog.data?.items ?? [];
  const g = glob.data;

  /** Classements calculés sur le catalogue chargé (plafonné à 1e8 de capitalisation
   *  pour éviter qu'un micro-actif sans volume domine les hausses). */
  const byCap = useMemo(() => [...items].sort((a, b) => (b.quote?.marketCap ?? 0) - (a.quote?.marketCap ?? 0)), [items]);
  const gainers = useMemo(
    () =>
      [...items]
        .filter((a) => a.quote?.change24h != null && (a.quote.marketCap ?? 0) > 1e7)
        .sort((a, b) => (b.quote!.change24h ?? 0) - (a.quote!.change24h ?? 0))
        .slice(0, 5),
    [items],
  );
  const losers = useMemo(
    () =>
      [...items]
        .filter((a) => a.quote?.change24h != null && (a.quote.marketCap ?? 0) > 1e7)
        .sort((a, b) => (a.quote!.change24h ?? 0) - (b.quote!.change24h ?? 0))
        .slice(0, 5),
    [items],
  );
  const stablecoins = useMemo(() => items.filter((a) => STABLE_RE.test(a.symbol)), [items]);

  const visible = useMemo(() => {
    let list = items;
    if (preset === 'favorites') list = list.filter((a) => ids.has(a.id));
    else if (preset === 'gainers') list = gainers;
    else if (preset === 'losers') list = losers;
    else if (preset === 'stable') list = stablecoins;
    else if (preset === 'new') list = [...list].sort((a, b) => (b.rank ?? 1e9) - (a.rank ?? 1e9));
    else if (preset === 'volume') list = [...list].sort((a, b) => (b.quote?.volume24h ?? 0) - (a.quote?.volume24h ?? 0));
    return list.slice(0, shown);
  }, [items, preset, ids, gainers, losers, stablecoins, shown]);

  const onSort = (key: SortKey) => {
    if (sort === key) setDir((d) => (d === 'desc' ? 'asc' : 'desc'));
    else {
      setSort(key);
      setDir(key === 'rank' ? 'asc' : 'desc');
    }
  };
  const sortState = (key: SortKey): 'asc' | 'desc' | false =>
    sort === key ? (dir === 'desc' ? 'desc' : 'asc') : false;

  const presetLabel: Record<Preset, string> = {
    all: t('common.all'),
    cap: t('markets.sortCap'),
    volume: t('markets.sortVolume'),
    gainers: t('dash.topGainers'),
    losers: t('dash.topLosers'),
    new: t('markets.newAssets'),
    stable: t('markets.stablecoins'),
    favorites: t('markets.favorites'),
  };

  return (
    <div>
      {/* ── Bandeau de synthèse ─────────────────────────────────────────────── */}
      <div className="mk-top">
        <div className="mk-top__head">
          <h1 className="pv-page-head__title">{t('nav.markets')}</h1>
          <ProvenanceTag provenance={glob.provenance} demo={glob.demo} compact />
        </div>
        <MetricRow className="pv-metrics--stack">
          <Metric
            label={t('dash.totalMarketCap')}
            value={g?.totalMarketCap != null ? formatCurrency(g.totalMarketCap, { locale: dateLocale, compact: true }) : '—'}
            delta={
              g?.marketCapChange24h != null ? (
                <ChangeText value={g.marketCapChange24h} digits={2} />
              ) : undefined
            }
            size="lg"
          />
          <Metric
            label={t('dash.volume24h')}
            value={g?.totalVolume24h != null ? formatCurrency(g.totalVolume24h, { locale: dateLocale, compact: true }) : '—'}
          />
          <Metric label={t('dash.btcDominance')} value={g?.btcDominance != null ? `${g.btcDominance.toFixed(1)}%` : '—'} />
          <Metric label={t('dash.ethDominance')} value={g?.ethDominance != null ? `${g.ethDominance.toFixed(1)}%` : '—'} />
          <Metric
            label={t('dash.assetsTracked')}
            value={g?.assetsTracked != null ? String(g.assetsTracked) : '—'}
            hint={presetLabel[preset]}
          />
        </MetricRow>
      </div>

      {/* ── Recherche + présélections ───────────────────────────────────────── */}
      <div className="mk-toolbar">
        <div className="mk-search">
          <Search size={16} aria-hidden />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t('markets.searchCoins')}
            aria-label={t('markets.searchCoins')}
            enterKeyHint="search"
          />
          {query ? (
            <button type="button" onClick={() => setQuery('')} aria-label={t('common.reset')}>
              <X size={15} />
            </button>
          ) : null}
        </div>
        <Periods
          ariaLabel={t('common.filters')}
          items={PRESETS.map((p) => ({ id: p, label: presetLabel[p] }))}
          value={preset}
          onChange={(p) => {
            setPreset(p);
            setShown(50);
          }}
        />
      </div>

      {/* ── Mouvements du jour ──────────────────────────────────────────────── */}
      <Section
        title={t('markets.movements')}
        subtitle={t('markets.movementsNote')}
        action={
          <span className="mk-moves__switches">
            <button type="button" className="mk-moves__sw" onClick={() => setPreset('gainers')} aria-pressed={preset === 'gainers'}>
              <TrendingUp size={13} /> {t('dash.topGainers')}
            </button>
            <button type="button" className="mk-moves__sw" onClick={() => setPreset('losers')} aria-pressed={preset === 'losers'}>
              <TrendingDown size={13} /> {t('dash.topLosers')}
            </button>
          </span>
        }
      >
        {catalog.loading && items.length === 0 ? (
          <Skeleton height={72} />
        ) : (
          <div className="mk-moves">
            <MoveList title={t('dash.topGainers')} items={gainers} onOpen={(id) => navigate(`/coins/${encodeURIComponent(id)}`)} />
            <MoveList title={t('dash.topLosers')} items={losers} onOpen={(id) => navigate(`/coins/${encodeURIComponent(id)}`)} />
          </div>
        )}
      </Section>

      {/* ── Tableau / lignes ────────────────────────────────────────────────── */}
      <Section
        title={presetLabel[preset]}
        subtitle={`${visible.length} ${t('common.of')} ${catalog.data?.total ?? items.length}`}
        action={
          <Button size="sm" variant="ghost" onClick={() => setShown((s) => s + 50)} disabled={shown >= items.length}>
            {t('common.viewMore')}
          </Button>
        }
        divider
      >
        {catalog.error && !catalog.data ? (
          <ErrorState message={catalog.error.message} onRetry={catalog.refetch} />
        ) : catalog.loading && !catalog.data ? (
          <div className="stack" style={{ gap: 8 }}>
            {[0, 1, 2, 3, 4, 5].map((i) => (
              <Skeleton key={i} height={44} />
            ))}
          </div>
        ) : visible.length === 0 ? (
          <EmptyState
            title={t('common.noResults')}
            description={preset === 'favorites' ? t('markets.addFavorite') : t('markets.searchCoins')}
            icon={<Star size={20} />}
          />
        ) : (
          <>
            <DataTable className="hide-sm">
              <thead>
                <tr>
                  <Th align="start" sort={sortState('rank')} onSort={() => onSort('rank')} className="mk-col-rank">
                    #
                  </Th>
                  <Th align="start">{t('markets.asset')}</Th>
                  <Th sort={sortState('price')} onSort={() => onSort('price')}>
                    {t('markets.price')}
                  </Th>
                  <Th sort={sortState('change')} onSort={() => onSort('change')}>
                    {t('markets.change24h')}
                  </Th>
                  <Th sort={sortState('cap')} onSort={() => onSort('cap')}>
                    {t('markets.marketCap')}
                  </Th>
                  <Th sort={sortState('volume')} onSort={() => onSort('volume')}>
                    {t('markets.volume')}
                  </Th>
                  <Th align="center">{t('markets.favorites')}</Th>
                </tr>
              </thead>
              <tbody>
                {visible.map((a) => (
                  <tr key={a.id} onClick={() => navigate(`/coins/${encodeURIComponent(a.id)}`)}>
                    <Td align="start" className="pv-rank">
                      {a.rank ?? '—'}
                    </Td>
                    <Td align="start">
                      <span className="pv-asset">
                        <AssetLogo asset={a} size="sm" />
                        <span className="pv-asset__id">
                          <span className="pv-asset__name">{a.name}</span>
                          <span className="pv-asset__sym">{a.symbol}</span>
                        </span>
                      </span>
                    </Td>
                    <Td>
                      <span className="pv-num">
                        {a.quote?.price != null ? formatCurrency(a.quote.price, { locale: dateLocale }) : '—'}
                      </span>
                    </Td>
                    <Td>
                      <ChangeText value={a.quote?.change24h} digits={2} />
                    </Td>
                    <Td>
                      {a.quote?.marketCap != null ? formatCurrency(a.quote.marketCap, { locale: dateLocale, compact: true }) : '—'}
                    </Td>
                    <Td>
                      {a.quote?.volume24h != null ? formatCurrency(a.quote.volume24h, { locale: dateLocale, compact: true }) : '—'}
                    </Td>
                    <Td align="center">
                      <span onClick={(e) => e.stopPropagation()}>
                        <FavoriteButton assetId={a.id} symbol={a.symbol} />
                      </span>
                    </Td>
                  </tr>
                ))}
              </tbody>
            </DataTable>

            {/* Téléphone : lignes compactes, pas un tableau réduit. */}
            <ul className="mk-lines hide-md">
              {visible.map((a) => (
                <li key={a.id}>
                  <button type="button" className="mk-line" onClick={() => navigate(`/coins/${encodeURIComponent(a.id)}`)}>
                    <AssetLogo asset={a} size="sm" />
                    <span className="mk-line__id">
                      <span className="mk-line__name">{a.name}</span>
                      <span className="mk-line__sub">
                        {a.symbol}
                        {a.quote?.marketCap != null ? ` · ${formatCurrency(a.quote.marketCap, { locale: dateLocale, compact: true })}` : ''}
                      </span>
                    </span>
                    <span className="mk-line__nums">
                      <span className="mk-line__price">
                        {a.quote?.price != null ? formatCurrency(a.quote.price, { locale: dateLocale }) : '—'}
                      </span>
                      <span className={`mk-line__change${(a.quote?.change24h ?? 0) < 0 ? ' is-down' : ''}`}>
                        {a.quote?.change24h == null ? '—' : formatPercent(a.quote.change24h, dateLocale)}
                      </span>
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          </>
        )}
      </Section>
    </div>
  );
}

/** Liste de mouvements : nom, symbole, variation. Deux colonnes sur grand écran. */
function MoveList({ title, items, onOpen }: { title: string; items: AssetWithQuote[]; onOpen: (id: string) => void }) {
  const { t, dateLocale } = usePrefs();
  return (
    <div className="mk-move">
      <div className="mk-move__title">{title}</div>
      {items.length === 0 ? (
        <p className="pv-list__sub" style={{ padding: '8px 0' }}>
          {t('common.noData')}
        </p>
      ) : (
        <div className="pv-list">
          {items.map((a) => (
            <button key={a.id} type="button" className="pv-list__row mk-move__row" onClick={() => onOpen(a.id)}>
              <AssetLogo asset={a} size="sm" />
              <span className="pv-list__id">
                <span className="pv-list__name">{a.name}</span>
                <span className="pv-list__sub">{a.symbol}</span>
              </span>
              <span className={`pv-list__change${(a.quote?.change24h ?? 0) < 0 ? ' is-down' : ''}`}>
                {a.quote?.change24h == null ? '—' : formatPercent(a.quote.change24h, dateLocale)}
              </span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
