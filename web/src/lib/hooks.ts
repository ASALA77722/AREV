/**
 * AREV — hooks de données.
 * Cache mémoire partagé + déduplication des requêtes concurrentes + sondage
 * respectueux du quota (pause quand l'onglet est masqué). Les erreurs sont
 * exposées explicitement pour que l'UI puisse montrer « indisponible » plutôt
 * que d'afficher une valeur inventée.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type {
  Alert,
  AssetWithQuote,
  CandleSeries,
  EconomicEvent,
  GlobalMarket,
  NewsItem,
  Paginated,
  Portfolio,
  PortfolioSummary,
  Provenance,
  RadarSignal,
  Timeframe,
  WatchlistEntry,
} from '@arev/shared';
import { api, ApiError, qs, type Envelope } from './api';

interface CacheEntry {
  data: unknown;
  at: number;
  provenance?: Provenance;
  demo?: boolean;
}

const cache = new Map<string, CacheEntry>();
const inflight = new Map<string, Promise<Envelope<unknown>>>();

export interface QueryState<T> {
  data: T | null;
  error: ApiError | null;
  loading: boolean;
  /** true pendant un rafraîchissement alors qu'une donnée est déjà affichée. */
  revalidating: boolean;
  provenance?: Provenance;
  demo?: boolean;
  refetch: () => void;
  updatedAt: number | null;
}

export interface QueryOptions {
  /** Intervalle de sondage en ms (0 = pas de sondage). */
  pollMs?: number;
  /** Âge maximal accepté depuis le cache avant revalidation en arrière-plan. */
  staleMs?: number;
  enabled?: boolean;
}

function friendlyError(err: unknown): ApiError {
  if (err instanceof ApiError) return err;
  return new ApiError(0, 'unknown', (err as Error)?.message ?? 'Unexpected error');
}

export function useQuery<T>(
  key: string | null,
  fetcher: () => Promise<Envelope<T>>,
  opts: QueryOptions = {},
): QueryState<T> {
  const { pollMs = 0, staleMs = 0, enabled = true } = opts;
  const [data, setData] = useState<T | null>(() => (key ? ((cache.get(key)?.data as T) ?? null) : null));
  const [error, setError] = useState<ApiError | null>(null);
  const [loading, setLoading] = useState<boolean>(() => (key ? !cache.has(key) : false));
  const [revalidating, setRevalidating] = useState(false);
  const [meta, setMeta] = useState<{ provenance?: Provenance; demo?: boolean; at: number | null }>(() => ({
    provenance: key ? cache.get(key)?.provenance : undefined,
    demo: key ? cache.get(key)?.demo : undefined,
    at: key ? (cache.get(key)?.at ?? null) : null,
  }));
  const mounted = useRef(true);
  const counter = useRef(0);

  const run = useCallback(
    async (force: boolean) => {
      if (!key || !enabled) return;
      const cached = cache.get(key);
      const fresh = cached && staleMs > 0 && Date.now() - cached.at < staleMs;
      if (!force && fresh) {
        setData(cached.data as T);
        setLoading(false);
        return;
      }
      const ticket = ++counter.current;
      if (cached) setRevalidating(true);
      else setLoading(true);
      try {
        let p = inflight.get(key) as Promise<Envelope<T>> | undefined;
        if (!p) {
          p = fetcher().finally(() => inflight.delete(key));
          inflight.set(key, p as Promise<Envelope<unknown>>);
        }
        const env = await p;
        if (!mounted.current || ticket !== counter.current) return;
        const at = Date.now();
        cache.set(key, { data: env.data, at, provenance: env.provenance, demo: env.demo });
        setData(env.data);
        setError(null);
        setMeta({ provenance: env.provenance, demo: env.demo, at });
      } catch (err) {
        if (!mounted.current || ticket !== counter.current) return;
        setError(friendlyError(err));
        // Conserve la dernière donnée connue : l'UI peut l'afficher comme périmée.
        const fallback = cache.get(key);
        if (fallback) setData(fallback.data as T);
      } finally {
        if (mounted.current && ticket === counter.current) {
          setLoading(false);
          setRevalidating(false);
        }
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [key, enabled, staleMs],
  );

  useEffect(() => {
    mounted.current = true;
    void run(false);
    return () => {
      mounted.current = false;
    };
  }, [run]);

  useEffect(() => {
    if (!pollMs || !key || !enabled) return;
    let timer: number | undefined;
    const tick = () => {
      if (document.visibilityState === 'visible') void run(true);
      timer = window.setTimeout(tick, pollMs);
    };
    timer = window.setTimeout(tick, pollMs);
    return () => {
      if (timer) window.clearTimeout(timer);
    };
  }, [pollMs, run, key, enabled]);

  const refetch = useCallback(() => {
    void run(true);
  }, [run]);

  return { data, error, loading, revalidating, provenance: meta.provenance, demo: meta.demo, refetch, updatedAt: meta.at };
}

// ── Requêtes spécifiques ──────────────────────────────────────────────────

export function useGlobal(pollMs = 90_000) {
  return useQuery<GlobalMarket>('global', () => api.get<Envelope<GlobalMarket>>('/api/markets/global'), {
    pollMs,
    staleMs: 60_000,
  });
}

export interface CatalogParams {
  q?: string;
  network?: string;
  category?: string;
  verification?: string;
  sort?: string;
  dir?: string;
  page?: number;
  pageSize?: number;
}

export function useCatalog(params: CatalogParams, pollMs = 60_000) {
  const key = `catalog:${JSON.stringify(params)}`;
  return useQuery<Paginated<AssetWithQuote>>(
    key,
    () => api.get<Envelope<Paginated<AssetWithQuote>>>(`/api/markets/assets${qs(params)}`),
    { pollMs, staleMs: 45_000 },
  );
}

export function useAsset(idOrSymbol: string | undefined) {
  return useQuery<AssetWithQuote>(
    idOrSymbol ? `asset:${idOrSymbol}` : null,
    () => api.get<Envelope<AssetWithQuote>>(`/api/markets/assets/${encodeURIComponent(idOrSymbol!)}`),
    { pollMs: 60_000, staleMs: 45_000 },
  );
}

export function useCandles(assetId: string | undefined, timeframe: Timeframe) {
  return useQuery<CandleSeries>(
    assetId ? `candles:${assetId}:${timeframe}` : null,
    () =>
      api.get<Envelope<CandleSeries>>(
        `/api/markets/assets/${encodeURIComponent(assetId!)}/candles?timeframe=${timeframe}`,
      ),
    { staleMs: 60_000 },
  );
}

export function useRadar(kind?: string) {
  return useQuery<RadarSignal[]>('radar:' + (kind ?? ''), () => api.get<Envelope<RadarSignal[]>>(`/api/markets/radar${qs({ kind })}`), {
    pollMs: 120_000,
    staleMs: 60_000,
  });
}

export interface NewsEnvelope extends Array<NewsItem> {}

export function useNews(params: { category?: string; q?: string } = {}) {
  const key = `news:${JSON.stringify(params)}`;
  return useQuery<NewsItem[]>(key, () => api.get<Envelope<NewsItem[]>>(`/api/news${qs(params)}`), {
    pollMs: 300_000,
    staleMs: 120_000,
  });
}

export function useEvents() {
  return useQuery<EconomicEvent[]>('events', () => api.get<Envelope<EconomicEvent[]>>('/api/events'), {
    pollMs: 900_000,
    staleMs: 300_000,
  });
}

export function useAlerts(enabled: boolean) {
  return useQuery<Alert[]>(
    enabled ? 'alerts' : null,
    () => api.get<Envelope<Alert[]>>('/api/alerts'),
    { staleMs: 10_000 },
  );
}

export function useWatchlistEntries(enabled: boolean) {
  return useQuery<WatchlistEntry[]>(
    enabled ? 'watchlist' : null,
    () => api.get<Envelope<WatchlistEntry[]>>('/api/watchlist'),
    { staleMs: 10_000 },
  );
}

export function usePortfolios(enabled: boolean) {
  return useQuery<Portfolio[]>(
    enabled ? 'portfolios' : null,
    () => api.get<Envelope<Portfolio[]>>('/api/portfolio'),
    { staleMs: 5_000 },
  );
}

export function usePortfolio(id: string | undefined, enabled = true) {
  return useQuery<PortfolioSummary>(
    id && enabled ? `portfolio:${id}` : null,
    () => api.get<Envelope<PortfolioSummary>>(`/api/portfolio/${encodeURIComponent(id!)}`),
    { pollMs: 60_000, staleMs: 20_000 },
  );
}

/** Invalidation explicite du cache après une mutation. */
export function invalidate(prefix: string): void {
  for (const key of [...cache.keys()]) if (key.startsWith(prefix)) cache.delete(key);
}

export function clearQueryCache(): void {
  cache.clear();
  inflight.clear();
}

// ── Hook utilitaire : prix précédent pour animer les changements ──────────
export function usePrevious<T>(value: T): T | undefined {
  const ref = useRef<T>();
  useEffect(() => {
    ref.current = value;
  }, [value]);
  return ref.current;
}

/** Détecte la direction d'un changement pour l'animation de prix. */
export function usePriceFlash(value: number | null | undefined): 'up' | 'down' | null {
  const prev = usePrevious(value);
  const [flash, setFlash] = useState<'up' | 'down' | null>(null);
  useEffect(() => {
    if (prev == null || value == null || prev === value) return;
    setFlash(value > prev ? 'up' : 'down');
    const timer = setTimeout(() => setFlash(null), 900);
    return () => clearTimeout(timer);
  }, [value, prev]);
  return flash;
}

/** Compte à rebours simple (utilisé pour la fraîcheur des données). */
export function useTicker(intervalMs = 1000): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), intervalMs);
    return () => clearInterval(id);
  }, [intervalMs]);
  return now;
}


export function useMediaQuery(query: string): boolean {
  const [matches, setMatches] = useState(() =>
    typeof window !== 'undefined' && window.matchMedia ? window.matchMedia(query).matches : false,
  );
  useEffect(() => {
    if (!window.matchMedia) return;
    const mql = window.matchMedia(query);
    const handler = () => setMatches(mql.matches);
    handler();
    mql.addEventListener('change', handler);
    return () => mql.removeEventListener('change', handler);
  }, [query]);
  return matches;
}

