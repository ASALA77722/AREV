/**
 * AREV — service de marché.
 *
 * Règles de provenance (cahier des charges §28) :
 *  - `live`      : obtenu à l'instant d'un fournisseur externe
 *  - `cached`    : obtenu récemment, servi depuis le cache (TTL non expiré)
 *  - `stale`     : cache expiré, fournisseur injoignable → affiché comme périmé
 *  - `unavailable` : aucune donnée. On ne fabrique JAMAIS une valeur.
 *  - `synthetic` : jeu de démonstration, étiqueté DEMO dans l'interface
 */
import type {
  Asset,
  AssetWithQuote,
  CandleSeries,
  DataStatus,
  GlobalMarket,
  Paginated,
  Provenance,
  Quote,
  Timeframe,
} from '@arev/shared';
import { config } from '../config.js';
import { cache } from '../db/index.js';
import {
  demoAssets,
  demoAssetsWithQuotes,
  demoCandles,
  demoGlobal,
  demoState,
} from '../providers/demo-data.js';
import { fetchJson, ProviderError, rateLimitSnapshot, PROVIDER_META } from '../providers/http.js';

type CoinGeckoMarket = {
  id: string;
  symbol: string;
  name: string;
  image: string | null;
  current_price: number | null;
  market_cap: number | null;
  market_cap_rank: number | null;
  fully_diluted_valuation: number | null;
  total_volume: number | null;
  high_24h: number | null;
  low_24h: number | null;
  price_change_percentage_1h_in_currency?: number | null;
  price_change_percentage_24h_in_currency?: number | null;
  price_change_percentage_7d_in_currency?: number | null;
  price_change_percentage_30d_in_currency?: number | null;
  circulating_supply: number | null;
  total_supply: number | null;
  max_supply: number | null;
  ath: number | null;
  ath_change_percentage: number | null;
  atl: number | null;
  last_updated?: string;
  platforms?: Record<string, string>;
};

function normalizeNetwork(key: string): string {
  const map: Record<string, string> = {
    '': 'Native',
    ethereum: 'Ethereum',
    'polygon-pos': 'Polygon',
    'binance-smart-chain': 'BNB Chain',
    solana: 'Solana',
    'arbitrum-one': 'Arbitrum',
    'optimistic-ethereum': 'Optimism',
    base: 'Base',
    avalanche: 'Avalanche',
    'the-open-network': 'TON',
    tron: 'Tron',
    'xrp-ledger': 'XRP Ledger',
    'bitcoin': 'Bitcoin',
  };
  return map[key] ?? key;
}

function toAsset(m: CoinGeckoMarket, provenance: Provenance): Asset {
  const platforms = Object.entries(m.platforms ?? {}).filter(([, addr]) => Boolean(addr));
  const networks = platforms.length > 0 ? platforms.map(([k]) => normalizeNetwork(k)) : [m.name];
  return {
    id: m.id,
    providerIds: { coingecko: m.id },
    name: m.name,
    symbol: m.symbol.toUpperCase(),
    image: m.image,
    networks: Array.from(new Set(networks)),
    contractAddresses: platforms.map(([k, address]) => ({ network: normalizeNetwork(k), address })),
    rank: m.market_cap_rank,
    categories: [],
    // Un actif listé par un fournisseur reconnu avec marché et rang est « vérifié ».
    verification: m.market_cap && m.market_cap_rank ? 'verified' : m.current_price ? 'unverified' : 'insufficient',
    links: {},
    provenance,
  };
}

function toQuote(m: CoinGeckoMarket, provenance: Provenance): Quote {
  return {
    assetId: m.id,
    price: m.current_price,
    change1h: m.price_change_percentage_1h_in_currency ?? null,
    change24h: m.price_change_percentage_24h_in_currency ?? null,
    change7d: m.price_change_percentage_7d_in_currency ?? null,
    change30d: m.price_change_percentage_30d_in_currency ?? null,
    marketCap: m.market_cap,
    fullyDilutedValuation: m.fully_diluted_valuation,
    volume24h: m.total_volume,
    high24h: m.high_24h,
    low24h: m.low_24h,
    circulatingSupply: m.circulating_supply,
    totalSupply: m.total_supply,
    maxSupply: m.max_supply,
    ath: m.ath,
    athChangePercentage: m.ath_change_percentage,
    atl: m.atl,
    dominance: null,
    provenance,
  };
}

function provenanceFrom(source: Provenance['source'], fetchedAt: string, fromCache: boolean, stale: boolean): Provenance {
  const status: DataStatus = stale ? 'stale' : fromCache ? 'cached' : 'live';
  return { source, fetchedAt, status };
}

export interface CatalogResult {
  assets: AssetWithQuote[];
  provenance: Provenance;
  /** true si le jeu renvoyé est le jeu de démonstration. */
  demo: boolean;
}

/**
 * Catalogue complet. CoinGecko `/coins/markets` avec pagination :
 * le plan public limite à 250 par page ; on pagine jusqu'à épuisement ou
 * jusqu'à `maxPages` pour respecter le quota.
 */
export async function getCatalog(opts: { maxPages?: number; forceDemo?: boolean } = {}): Promise<CatalogResult> {
  const allowLive = config.dataMode !== 'demo' && !opts.forceDemo;
  if (allowLive) {
    try {
      const assetMap = new Map<string, Asset>();
      const quoteMap = new Map<string, Quote>();
      let fetchedAt = '';
      let anyCache = false;
      let anyStale = false;
      const perPage = 250;
      const maxPages = opts.maxPages ?? 4;
      for (let page = 1; page <= maxPages; page++) {
        const res = await fetchJson<CoinGeckoMarket[]>({
          provider: 'coingecko',
          url: `${config.providers.coingecko.baseUrl}/coins/markets?vs_currency=usd&order=market_cap_desc&per_page=${perPage}&page=${page}&sparkline=false&price_change_percentage=1h,24h,7d,30d`,
          headers: config.providers.coingecko.apiKey ? { 'x-cg-demo-api-key': config.providers.coingecko.apiKey } : undefined,
          rateLimitPerMin: config.providers.coingecko.rateLimitPerMin,
          ttlMs: config.cacheTtlMs.catalog,
          retries: 1,
        });
        fetchedAt = res.fetchedAt;
        anyCache ||= res.fromCache;
        anyStale ||= res.stale;
        const provenance = provenanceFrom('coingecko', res.fetchedAt, res.fromCache, res.stale);
        for (const m of res.data) {
          const asset = toAsset(m, provenance);
          assetMap.set(asset.id, asset);
          quoteMap.set(asset.id, toQuote(m, provenance));
        }
        if (res.data.length < perPage) break;
        if (res.fromCache) break; // cache : la page 1 suffit, les suivantes sont déjà couvertes
      }
      if (assetMap.size > 0) {
        const assets = [...assetMap.values()]
          .map((a) => ({ ...a, quote: quoteMap.get(a.id) ?? null }))
          .sort((a, b) => (a.rank ?? 1e9) - (b.rank ?? 1e9));
        return {
          assets,
          provenance: provenanceFrom('coingecko', fetchedAt, anyCache, anyStale),
          demo: false,
        };
      }
    } catch (err) {
      if (config.dataMode === 'live') {
        // Mode strict : on signale l'indisponibilité, on n'invente rien.
        return {
          assets: [],
          provenance: {
            source: 'coingecko',
            fetchedAt: new Date().toISOString(),
            status: 'unavailable',
          },
          demo: false,
        };
      }
      void err;
    }
  }
  // Repli démo étiqueté (mode hybrid).
  const now = new Date();
  const assets = demoAssetsWithQuotes(now.getTime());
  return {
    assets,
    provenance: { source: 'demo', fetchedAt: now.toISOString(), status: 'synthetic', synthetic: true },
    demo: true,
  };
}

export interface SearchOptions {
  query?: string;
  network?: string;
  category?: string;
  verification?: 'verified' | 'unverified' | 'insufficient';
  favorites?: string[];
  sort?: 'cap' | 'volume' | 'price' | 'change' | 'rank' | 'name';
  dir?: 'asc' | 'desc';
  page?: number;
  pageSize?: number;
}

export function filterCatalog(assets: AssetWithQuote[], opts: SearchOptions): Paginated<AssetWithQuote> {
  const q = opts.query?.trim().toLowerCase() ?? '';
  let list = assets;
  if (q) {
    const isAddress = /^0x[a-f0-9]{20,}$/i.test(q) || /^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(opts.query!.trim());
    list = list.filter((a) => {
      if (a.name.toLowerCase().includes(q)) return true;
      if (a.symbol.toLowerCase() === q || a.symbol.toLowerCase().startsWith(q)) return true;
      if (a.networks.some((n) => n.toLowerCase().includes(q))) return true;
      if (isAddress && a.contractAddresses.some((c) => c.address.toLowerCase().includes(q))) return true;
      return false;
    });
  }
  if (opts.network) {
    const n = opts.network.toLowerCase();
    list = list.filter((a) => a.networks.some((x) => x.toLowerCase() === n));
  }
  if (opts.category) {
    list = list.filter((a) => a.categories.some((c) => c.toLowerCase() === opts.category!.toLowerCase()));
  }
  if (opts.verification) list = list.filter((a) => a.verification === opts.verification);
  if (opts.favorites && opts.favorites.length > 0) {
    const set = new Set(opts.favorites);
    list = list.filter((a) => set.has(a.id));
  }
  const key = opts.sort ?? 'rank';
  // Sens par défaut : classement croissant (1, 2, 3…), métriques décroissantes
  // (capitalisation, volume, variation). `dir` peut inverser ce choix.
  const dir = opts.dir ? (opts.dir === 'asc' ? 1 : -1) : key === 'rank' ? 1 : -1;
  const sorters: Record<string, (a: AssetWithQuote) => number> = {
    cap: (a) => a.quote?.marketCap ?? -1,
    volume: (a) => a.quote?.volume24h ?? -1,
    price: (a) => a.quote?.price ?? -1,
    change: (a) => a.quote?.change24h ?? -1e9,
    rank: (a) => a.rank ?? 1e9,
    name: () => 0,
  };
  if (key === 'name') {
    list = [...list].sort((a, b) => a.name.localeCompare(b.name) * dir);
  } else {
    list = [...list].sort((a, b) => (sorters[key](a) - sorters[key](b)) * dir);
  }
  const total = list.length;
  const page = Math.max(1, opts.page ?? 1);
  const pageSize = Math.min(250, Math.max(1, opts.pageSize ?? 50));
  const start = (page - 1) * pageSize;
  return {
    items: list.slice(start, start + pageSize),
    total,
    page,
    pageSize,
    hasMore: start + pageSize < total,
  };
}

export async function getGlobal(): Promise<{ global: GlobalMarket; demo: boolean }> {
  if (config.dataMode !== 'demo') {
    try {
      const res = await fetchJson<{
        data: {
          total_market_cap: Record<string, number>;
          total_volume: Record<string, number>;
          market_cap_percentage: Record<string, number>;
          market_cap_change_percentage_24h_usd: number;
          active_cryptocurrencies: number;
          last_updated?: number;
        };
      }>({
        provider: 'coingecko',
        url: `${config.providers.coingecko.baseUrl}/global`,
        headers: config.providers.coingecko.apiKey ? { 'x-cg-demo-api-key': config.providers.coingecko.apiKey } : undefined,
        rateLimitPerMin: config.providers.coingecko.rateLimitPerMin,
        ttlMs: config.cacheTtlMs.global,
      });
      const d = res.data.data;
      const catalog = await getCatalog({ maxPages: 1 });
      return {
        global: {
          totalMarketCap: d.total_market_cap.usd ?? null,
          totalVolume24h: d.total_volume.usd ?? null,
          marketCapChange24h: d.market_cap_change_percentage_24h_usd ?? null,
          btcDominance: d.market_cap_percentage.btc ?? null,
          ethDominance: d.market_cap_percentage.eth ?? null,
          assetsTracked: catalog.assets.length,
          activeCryptocurrencies: d.active_cryptocurrencies ?? null,
          fearGreed: null,
          provenance: provenanceFrom('coingecko', res.fetchedAt, res.fromCache, res.stale),
        },
        demo: false,
      };
    } catch (err) {
      if (config.dataMode === 'live') {
        return {
          global: {
            totalMarketCap: null,
            totalVolume24h: null,
            marketCapChange24h: null,
            btcDominance: null,
            ethDominance: null,
            assetsTracked: 0,
            activeCryptocurrencies: null,
            fearGreed: null,
            provenance: { source: 'coingecko', fetchedAt: new Date().toISOString(), status: 'unavailable' },
          },
          demo: false,
        };
      }
      void err;
    }
  }
  const catalog = await getCatalog();
  const g = demoGlobal(catalog.assets);
  return { global: g, demo: true };
}

export async function getAsset(idOrSymbol: string): Promise<{ asset: AssetWithQuote | null; demo: boolean }> {
  const lower = idOrSymbol.toLowerCase();
  if (config.dataMode !== 'demo' && !(await isCatalogDemoOnly())) {
    try {
      const res = await fetchJson<CoinGeckoMarket>({
        provider: 'coingecko',
        url: `${config.providers.coingecko.baseUrl}/coins/markets?vs_currency=usd&ids=${encodeURIComponent(lower)}&price_change_percentage=1h,24h,7d,30d`,
        headers: config.providers.coingecko.apiKey ? { 'x-cg-demo-api-key': config.providers.coingecko.apiKey } : undefined,
        rateLimitPerMin: config.providers.coingecko.rateLimitPerMin,
        ttlMs: config.cacheTtlMs.quotes,
      });
      const m = Array.isArray(res.data) ? res.data[0] : null;
      if (m) {
        const provenance = provenanceFrom('coingecko', res.fetchedAt, res.fromCache, res.stale);
        const asset = toAsset(m, provenance);
        return { asset: { ...asset, quote: toQuote(m, provenance) }, demo: false };
      }
    } catch (err) {
      if (config.dataMode === 'live' && !(err instanceof ProviderError)) throw err;
    }
  }
  const catalog = await getCatalog();
  const found =
    catalog.assets.find((a) => a.id === lower) ??
    catalog.assets.find((a) => a.symbol.toLowerCase() === lower) ??
    null;
  return { asset: found, demo: catalog.demo };
}

let catalogDemoCache: { value: boolean; at: number } | null = null;
async function isCatalogDemoOnly(): Promise<boolean> {
  if (catalogDemoCache && Date.now() - catalogDemoCache.at < 120_000) return catalogDemoCache.value;
  const c = await getCatalog({ maxPages: 1 });
  catalogDemoCache = { value: c.demo, at: Date.now() };
  return c.demo;
}

export async function getCandles(assetId: string, timeframe: Timeframe): Promise<CandleSeries> {
  const daysMap: Record<Timeframe, number> = { '1H': 1, '24H': 1, '7D': 7, '30D': 30, '90D': 90, '1Y': 365, ALL: 365 };
  if (config.dataMode !== 'demo') {
    try {
      const days = daysMap[timeframe];
      const res = await fetchJson<{ prices: [number, number][]; total_volumes: [number, number][] }>({
        provider: 'coingecko',
        url: `${config.providers.coingecko.baseUrl}/coins/${encodeURIComponent(assetId)}/market_chart?vs_currency=usd&days=${days}`,
        headers: config.providers.coingecko.apiKey ? { 'x-cg-demo-api-key': config.providers.coingecko.apiKey } : undefined,
        rateLimitPerMin: config.providers.coingecko.rateLimitPerMin,
        ttlMs: config.cacheTtlMs.candles,
      });
      if (res.data.prices?.length) {
        const volMap = new Map(res.data.total_volumes?.map(([t, v]) => [t, v]) ?? []);
        const candles = res.data.prices.map(([t, p], i, arr) => {
          const prev = i === 0 ? p : arr[i - 1][1];
          return {
            time: Math.floor(t / 1000),
            open: prev,
            high: Math.max(prev, p),
            low: Math.min(prev, p),
            close: p,
            volume: volMap.get(t) ?? 0,
          };
        });
        return {
          assetId,
          timeframe,
          candles,
          provenance: provenanceFrom('coingecko', res.fetchedAt, res.fromCache, res.stale),
        };
      }
    } catch (err) {
      if (config.dataMode === 'live') {
        return {
          assetId,
          timeframe,
          candles: [],
          provenance: { source: 'coingecko', fetchedAt: new Date().toISOString(), status: 'unavailable' },
        };
      }
      void err;
    }
  }
  return demoCandles(assetId, timeframe);
}

/** Prix courants pour le portefeuille : une seule passe sur le catalogue. */
export async function priceMap(): Promise<{ prices: Map<string, number>; provenance: Provenance; demo: boolean }> {
  const catalog = await getCatalog({ maxPages: 2 });
  const prices = new Map<string, number>();
  for (const a of catalog.assets) {
    if (a.quote?.price != null) {
      prices.set(a.id, a.quote.price);
      prices.set(a.symbol.toLowerCase(), a.quote.price);
    }
  }
  return { prices, provenance: catalog.provenance, demo: catalog.demo };
}

export function getPriceFor(assetId: string, symbol?: string): number | null {
  // Utilisé uniquement pour les compléments non critiques ; lit le cache demo.
  const s = demoState(symbol ?? assetId.toUpperCase());
  return Number.isFinite(s.price) ? s.price : null;
}

export function providerHealth() {
  const states = cache.get<unknown>('provider-health') ? null : null;
  void states;
  const rl = rateLimitSnapshot();
  return Object.entries(PROVIDER_META).map(([id, meta]) => ({
    id,
    label: meta.label,
    configured: meta.configured,
    docsUrl: meta.docsUrl,
    rateLimitTokens: rl[id]?.tokens ?? null,
  }));
}

export async function trackProviderLatency(): Promise<void> {
  // Le suivi individuel est effectué par fetchJson via providerState.
}

export const DEMO_ASSETS = demoAssets;
