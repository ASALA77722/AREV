/**
 * AREV — catalogue mondial des cryptomonnaies.
 * Recherche instantanée (nom, symbole, réseau, adresse de contrat), filtres
 * avancés, tri, favoris, pagination et chargement progressif. Chaque ligne
 * conserve son identifiant unique + réseau : un symbole seul n'identifie jamais
 * un actif.
 */
import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { Filter, Search, SlidersHorizontal, Star, TrendingUp, X } from 'lucide-react';
import { formatCurrency, formatPercent, type AssetVerification, type AssetWithQuote } from '@arev/shared';
import { usePrefs, useWatchlist } from '../providers/app';
import { useCatalog } from '../lib/hooks';
import {
  AssetLogo,
  ChangeText,
  FavoriteButton,
  MarketCapCell,
  PriceCell,
  VolumeCell,
} from '../components/market';
import {
  Badge,
  Button,
  Card,
  Chip,
  EmptyState,
  ErrorState,
  Input,
  ProvenanceTag,
  Segmented,
  Select,
  Skeleton,
} from '../components/ui';

const CATEGORIES = [
  'Bitcoin',
  'Ethereum',
  'Solana',
  'BNB Chain',
  'Base',
  'Polygon',
  'Arbitrum',
  'Optimism',
  'Avalanche',
  'TON',
  'Tron',
  'Stablecoins',
  'DeFi',
  'Gaming',
  'Intelligence artificielle',
  'Meme coins',
  'Infrastructure',
  'NFT',
  'RWA',
];
const NETWORKS = ['Bitcoin', 'Ethereum', 'Solana', 'BNB Chain', 'Base', 'Polygon', 'Arbitrum', 'Optimism', 'Avalanche', 'TON', 'Tron'];
const PAGE_SIZES = [25, 50, 100, 250];

type SortKey = 'rank' | 'cap' | 'volume' | 'price' | 'change';

export default function MarketsPage() {
  const { t, dateLocale } = usePrefs();
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const { has, ids } = useWatchlist();

  const [query, setQuery] = useState(params.get('q') ?? '');
  const [debounced, setDebounced] = useState(query);
  const [network, setNetwork] = useState(params.get('network') ?? '');
  const [category, setCategory] = useState(params.get('category') ?? '');
  const [verification, setVerification] = useState<AssetVerification | ''>('');
  const [sort, setSort] = useState<SortKey>((params.get('sort') as SortKey) ?? 'cap');
  const [dir, setDir] = useState<'asc' | 'desc'>((params.get('dir') as 'asc' | 'desc') ?? 'desc');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(50);
  const [shown, setShown] = useState(50);
  const [onlyFavorites, setOnlyFavorites] = useState(false);
  const [showFilters, setShowFilters] = useState(false);

  useEffect(() => {
    const timer = setTimeout(() => setDebounced(query.trim()), 220);
    return () => clearTimeout(timer);
  }, [query]);

  useEffect(() => {
    setPage(1);
    setShown(pageSize);
  }, [debounced, network, category, verification, sort, dir, onlyFavorites, pageSize]);

  const catalog = useCatalog(
    {
      q: debounced || undefined,
      network: network || undefined,
      category: category || undefined,
      verification: verification || undefined,
      sort,
      dir,
      page,
      pageSize: 250,
    },
    60_000,
  );

  const allItems = catalog.data?.items ?? [];
  const filtered = useMemo(
    () => (onlyFavorites ? allItems.filter((a) => ids.has(a.id)) : allItems),
    [allItems, onlyFavorites, ids],
  );
  const visible = filtered.slice(0, shown);
  const total = onlyFavorites ? filtered.length : (catalog.data?.total ?? 0);

  const activeFilterCount = [network, category, verification, debounced, onlyFavorites].filter(Boolean).length;

  const applyToUrl = (updates: Record<string, string | undefined>) => {
    const next = new URLSearchParams(params);
    for (const [k, v] of Object.entries(updates)) {
      if (v) next.set(k, v);
      else next.delete(k);
    }
    setParams(next, { replace: true });
  };

  const resetFilters = () => {
    setQuery('');
    setDebounced('');
    setNetwork('');
    setCategory('');
    setVerification('');
    setSort('cap');
    setDir('desc');
    setOnlyFavorites(false);
    applyToUrl({ q: undefined, network: undefined, category: undefined, sort: undefined, dir: undefined });
  };

  const onSort = (key: SortKey) => {
    if (sort === key) setDir((d) => (d === 'desc' ? 'asc' : 'desc'));
    else {
      setSort(key);
      setDir(key === 'rank' ? 'asc' : 'desc');
    }
  };

  const ariaSort = (key: SortKey): 'ascending' | 'descending' | 'none' =>
    sort === key ? (dir === 'desc' ? 'descending' : 'ascending') : 'none';

  const sortIndicator = (key: SortKey) =>
    sort === key ? <span className="sort-ind">{dir === 'desc' ? '▼' : '▲'}</span> : null;

  return (
    <div>
      <div className="page-head">
        <div>
          <span className="eyebrow">{t('nav.explore')}</span>
          <h1 style={{ marginTop: 6 }}>{t('nav.markets')}</h1>
          <p className="page-head__sub">{t('markets.searchCoins')}</p>
        </div>
        <div className="page-head__actions">
          <div className="row" style={{ gap: 6 }}>
            <ProvenanceTag provenance={catalog.provenance} demo={catalog.demo} />
          </div>
          <Button size="sm" variant="ghost" icon={<Filter size={14} />} onClick={() => setShowFilters((v) => !v)} aria-expanded={showFilters}>
            {t('common.filters')} {activeFilterCount > 0 ? `(${activeFilterCount})` : ''}
          </Button>
        </div>
      </div>

      <Card style={{ marginBottom: 14, padding: 12 }}>
        <div className="row row--wrap" style={{ gap: 8 }}>
          <div className="searchbox" style={{ flex: 1, minWidth: 240, maxWidth: 'none' }}>
            <Search size={15} />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={t('markets.searchCoins')}
              aria-label={t('markets.searchCoins')}
            />
            {query ? (
              <button
                onClick={() => setQuery('')}
                aria-label={t('common.reset')}
                style={{ position: 'absolute', right: 10, top: '50%', transform: 'translateY(-50%)', color: 'var(--text-faint)' }}
              >
                <X size={14} />
              </button>
            ) : null}
          </div>
          <Chip active={onlyFavorites} onClick={() => setOnlyFavorites((v) => !v)}>
            <Star size={12} fill={onlyFavorites ? 'currentColor' : 'none'} /> {t('markets.favorites')} ({ids.size})
          </Chip>
          <Segmented<SortKey>
            label={t('common.sort')}
            value={sort}
            onChange={(k) => {
              setSort(k);
              setDir(k === 'rank' ? 'asc' : 'desc');
            }}
            options={[
              { id: 'cap', label: t('markets.sortCap') },
              { id: 'volume', label: t('markets.sortVolume') },
              { id: 'change', label: t('markets.sortChange') },
              { id: 'price', label: t('markets.sortPrice') },
            ]}
          />
          {activeFilterCount > 0 ? (
            <Button size="sm" variant="ghost" onClick={resetFilters}>
              {t('common.reset')}
            </Button>
          ) : null}
        </div>

        {showFilters ? (
          <div className="anim-fade" style={{ marginTop: 12, paddingTop: 12, borderTop: '1px solid var(--line-soft)' }}>
            <div className="row row--wrap" style={{ gap: 8, marginBottom: 10 }}>
              <Select value={network} onChange={(e) => setNetwork(e.target.value)} aria-label={t('markets.network')} style={{ maxWidth: 190 }}>
                <option value="">{t('markets.network')} — {t('common.all')}</option>
                {NETWORKS.map((n) => (
                  <option key={n} value={n}>
                    {n}
                  </option>
                ))}
              </Select>
              <Select value={verification} onChange={(e) => setVerification(e.target.value as AssetVerification | '')} aria-label={t('markets.verified')} style={{ maxWidth: 200 }}>
                <option value="">{t('markets.verified')} — {t('common.all')}</option>
                <option value="verified">{t('markets.verified')}</option>
                <option value="unverified">{t('markets.unverified')}</option>
                <option value="insufficient">{t('markets.insufficient')}</option>
              </Select>
              <Select
                value={pageSize}
                onChange={(e) => setPageSize(Number(e.target.value))}
                aria-label={t('markets.rows')}
                style={{ maxWidth: 150 }}
              >
                {PAGE_SIZES.map((n) => (
                  <option key={n} value={n}>
                    {n} {t('markets.rows')}
                  </option>
                ))}
              </Select>
            </div>
            <div className="row row--wrap" style={{ gap: 6 }}>
              {CATEGORIES.map((c) => (
                <Chip key={c} active={category === c} onClick={() => setCategory(category === c ? '' : c)}>
                  {c}
                </Chip>
              ))}
            </div>
          </div>
        ) : null}
      </Card>

      {catalog.error && !catalog.data ? (
        <ErrorState message={catalog.error.message} onRetry={catalog.refetch} />
      ) : catalog.loading && !catalog.data ? (
        <Card style={{ padding: 0 }}>
          <div style={{ padding: 16 }} className="stack">
            {[0, 1, 2, 3, 4, 5, 6, 7].map((i) => (
              <Skeleton key={i} height={34} />
            ))}
          </div>
        </Card>
      ) : visible.length === 0 ? (
        <EmptyState
          title={t('common.noResults')}
          description={onlyFavorites ? t('markets.addFavorite') : t('markets.searchCoins')}
          icon={<SlidersHorizontal size={22} />}
          action={
            <Button size="sm" variant="secondary" onClick={resetFilters}>
              {t('common.reset')}
            </Button>
          }
        />
      ) : (
        <>
          {/* Mobile : hiérarchie au lieu d'une liste uniforme.
              1. l'actif de tête en carte vedette (logo, prix, variation, courbe) ;
              2. deux raccourcis (favoris, plus fortes variations) ;
              3. les autres actifs, groupés par capitalisation. */}
          {!onlyFavorites && visible.length > 2 ? (
            <div className="mk-mobile">
              <FeaturedAsset asset={visible[0]} onOpen={() => navigate(`/coins/${encodeURIComponent(visible[0].id)}`)} />

              <div className="mk-shortcuts">
                <button
                  type="button"
                  className="mk-shortcut"
                  aria-pressed={onlyFavorites}
                  onClick={() => setOnlyFavorites(true)}
                >
                  <Star size={17} />
                  <span>{t('markets.favorites')}</span>
                </button>
                <button
                  type="button"
                  className="mk-shortcut"
                  aria-pressed={sort === 'change'}
                  onClick={() => onSort('change')}
                >
                  <TrendingUp size={17} />
                  <span>{t('markets.change24h')}</span>
                </button>
              </div>

              <GroupList
                title={t('markets.marketCap')}
                assets={visible.slice(1)}
                onOpen={(id) => navigate(`/coins/${encodeURIComponent(id)}`)}
              />
            </div>
          ) : (
            <ul className="coin-list">
              {visible.map((a) => (
                <li key={`m-${a.id}`}>
                  <CoinCard asset={a} onOpen={() => navigate(`/coins/${encodeURIComponent(a.id)}`)} />
                </li>
              ))}
            </ul>
          )}

          <div className="table-wrap hide-sm">
            <table className="table">
              <thead>
                <tr>
                  <th aria-sort={ariaSort('rank')} style={{ width: 54 }} className="sortable" onClick={() => onSort('rank')} onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onSort('rank'); } }} tabIndex={0} role="columnheader">
                    {t('markets.rank')} {sortIndicator('rank')}
                  </th>
                  <th>{t('markets.asset')}</th>
                  <th aria-sort={ariaSort('price')} className="sortable" onClick={() => onSort('price')} onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onSort('price'); } }} tabIndex={0} role="columnheader">
                    {t('markets.price')} {sortIndicator('price')}
                  </th>
                  <th aria-sort={ariaSort('change')} className="sortable" onClick={() => onSort('change')} onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onSort('change'); } }} tabIndex={0} role="columnheader">
                    {t('markets.change24h')} {sortIndicator('change')}
                  </th>
                  <th className="hide-sm">{t('markets.change7d')}</th>
                  <th aria-sort={ariaSort('cap')} className="sortable" onClick={() => onSort('cap')} onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onSort('cap'); } }} tabIndex={0} role="columnheader">
                    {t('markets.marketCap')} {sortIndicator('cap')}
                  </th>
                  <th aria-sort={ariaSort('volume')} className="sortable hide-sm" onClick={() => onSort('volume')} onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onSort('volume'); } }} tabIndex={0} role="columnheader">
                    {t('markets.volume')} {sortIndicator('volume')}
                  </th>
                  <th className="hide-sm">{t('markets.change1h')}</th>
                  <th style={{ width: 40 }} aria-label={t('markets.favorites')} />
                </tr>
              </thead>
              <tbody>
                {visible.map((a) => (
                  <AssetTableRow key={a.id} asset={a} onOpen={() => navigate(`/coins/${encodeURIComponent(a.id)}`)} favorite={has(a.id)} />
                ))}
              </tbody>
            </table>
          </div>

          <div className="row" style={{ marginTop: 14, justifyContent: 'space-between', flexWrap: 'wrap', gap: 10 }}>
            <span className="faint" style={{ fontSize: 12 }}>
              {visible.length} {t('common.of')} {total} · {t('common.page')} {page}
              {catalog.revalidating ? ' · refreshing…' : ''}
            </span>
            <div className="row" style={{ gap: 8 }}>
              {shown < filtered.length ? (
                <Button size="sm" variant="secondary" onClick={() => setShown((s) => s + pageSize)}>
                  {t('common.viewMore')}
                </Button>
              ) : null}
              <Button size="sm" variant="ghost" disabled={page <= 1} onClick={() => { setPage((p) => Math.max(1, p - 1)); window.scrollTo({ top: 0 }); }}>
                {t('common.previous')}
              </Button>
              <Button size="sm" variant="ghost" disabled={!catalog.data?.hasMore && shown >= filtered.length} onClick={() => { setPage((p) => p + 1); setShown(pageSize); window.scrollTo({ top: 0 }); }}>
                {t('common.next')}
              </Button>
            </div>
          </div>
        </>
      )}
    </div>
  );
}

function AssetTableRow({
  asset,
  onOpen,
  favorite,
}: {
  asset: AssetWithQuote;
  onOpen: () => void;
  favorite: boolean;
}) {
  const { t, dateLocale } = usePrefs();
  const q = asset.quote;
  return (
    <tr className="is-clickable" onClick={onOpen}>
      <td className="rank-cell">{asset.rank ?? '—'}</td>
      <td>
        <div className="cell-asset">
          <AssetLogo asset={asset} />
          <div className="cell-asset__meta">
            <span className="cell-asset__name">
              {asset.name}
              {asset.verification === 'verified' ? (
                <span title={t('markets.verified')} style={{ color: 'var(--accent)', marginLeft: 5, fontSize: 10 }}>
                  ✓
                </span>
              ) : asset.verification === 'insufficient' ? (
                <span title={t('markets.insufficient')} className="faint" style={{ marginLeft: 5, fontSize: 10 }}>
                  ?
                </span>
              ) : null}
            </span>
            <span className="cell-asset__sym">
              {asset.symbol}
              {asset.networks[0] ? ` · ${asset.networks[0]}` : ''}
            </span>
          </div>
        </div>
      </td>
      <td>
        <PriceCell value={q?.price} flash />
      </td>
      <td>
        <ChangeText value={q?.change24h} digits={2} />
      </td>
      <td className="hide-sm">
        <ChangeText value={q?.change7d} digits={2} />
      </td>
      <td>
        <MarketCapCell value={q?.marketCap} />
      </td>
      <td className="hide-sm">
        <VolumeCell value={q?.volume24h} />
      </td>
      <td className="hide-sm">
        <ChangeText value={q?.change1h} digits={2} />
      </td>
      <td onClick={(e) => e.stopPropagation()}>
        <FavoriteButton assetId={asset.id} symbol={asset.symbol} />
      </td>
    </tr>
  );
}

/**
 * Carte d'actif pour mobile : cible tactile pleine largeur, prix lisible sans
 * zoom, variation colorée, capitalisation secondaire. Aucune donnée inventée :
 * un champ absent affiche « — ».
 */
function CoinCard({ asset, onOpen }: { asset: AssetWithQuote; onOpen: () => void }) {
  const { t, dateLocale } = usePrefs();
  const q = asset.quote;
  const up = (q?.change24h ?? 0) >= 0;
  return (
    <div className="coin-card">
      <button type="button" className="coin-card__main" onClick={onOpen}>
        <AssetLogo asset={asset} />
        <span className="coin-card__id">
          <span className="coin-card__name">
            {asset.name}
            {asset.rank != null ? <span className="coin-card__rank">#{asset.rank}</span> : null}
          </span>
          <span className="coin-card__sym">
            {asset.symbol}
            {asset.networks[0] ? ` · ${asset.networks[0]}` : ''}
          </span>
        </span>
        <span className="coin-card__nums">
          <span className="coin-card__price">
            {q?.price != null ? formatCurrency(q.price, { locale: dateLocale }) : '—'}
          </span>
          <span className={`coin-card__change${up ? '' : ' is-down'}`}>
            {q?.change24h == null ? '—' : formatPercent(q.change24h, dateLocale)}
          </span>
        </span>
      </button>
      <div className="coin-card__foot">
        <span className="faint">
          {t('markets.marketCap')} · {q?.marketCap != null ? formatCurrency(q.marketCap, { locale: dateLocale, compact: true }) : '—'}
        </span>
        <span className="spacer" />
        <FavoriteButton assetId={asset.id} symbol={asset.symbol} />
      </div>
    </div>
  );
}

/**
 * Carte vedette : l'actif de tête, traité comme un élément d'interface et non
 * comme une ligne de liste. La courbe vient de la série réelle de l'actif.
 */
function FeaturedAsset({ asset, onOpen }: { asset: AssetWithQuote; onOpen: () => void }) {
  const { t, dateLocale } = usePrefs();
  const q = asset.quote;
  const up = (q?.change24h ?? 0) >= 0;
  return (
    <button type="button" className="mk-featured" onClick={onOpen}>
      <span className="mk-featured__top">
        <AssetLogo asset={asset} size="lg" />
        <span className="mk-featured__id">
          <span className="mk-featured__name">{asset.name}</span>
          <span className="mk-featured__sym">{asset.symbol}</span>
        </span>
        <span className={`mk-featured__badge${up ? '' : ' is-down'}`}>
          {q?.change24h == null ? '—' : formatPercent(q.change24h, dateLocale)}
        </span>
      </span>
      <span className="mk-featured__price">
        {q?.price != null ? formatCurrency(q.price, { locale: dateLocale }) : '—'}
      </span>
      <span className="mk-featured__cap">
        {t('markets.marketCap')} · {q?.marketCap != null ? formatCurrency(q.marketCap, { locale: dateLocale, compact: true }) : '—'}
      </span>
    </button>
  );
}

/**
 * Liste groupée : un en-tête de section, puis des lignes compactes. Évite
 * l'empilement de cartes identiques qui rend l'écran monotone.
 */
function GroupList({ title, assets, onOpen }: { title: string; assets: AssetWithQuote[]; onOpen: (id: string) => void }) {
  const { t, dateLocale } = usePrefs();
  if (assets.length === 0) return null;
  return (
    <div className="mk-group">
      <div className="mk-group__head">
        <span>{title}</span>
        <span className="faint">{assets.length}</span>
      </div>
      <ul>
        {assets.map((a) => {
          const q = a.quote;
          const up = (q?.change24h ?? 0) >= 0;
          return (
            <li key={a.id}>
              <button type="button" className="mk-row" onClick={() => onOpen(a.id)}>
                <AssetLogo asset={a} size="sm" />
                <span className="mk-row__id">
                  <span className="mk-row__name">{a.name}</span>
                  <span className="mk-row__sym">{a.symbol}</span>
                </span>
                <span className="mk-row__nums">
                  <span className="mk-row__price">
                    {q?.price != null ? formatCurrency(q.price, { locale: dateLocale }) : '—'}
                  </span>
                  <span className={`mk-row__change${up ? '' : ' is-down'}`}>
                    {q?.change24h == null ? t('common.noData') : formatPercent(q.change24h, dateLocale)}
                  </span>
                </span>
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
