/**
 * AREV — client HTTP fournisseur.
 * Timeouts, réessais limités, limitation de débit par fournisseur, cache
 * persistant et enregistrement de l'état de santé. Aucune clé n'est loggée.
 */
import { config } from '../config.js';
import { cache, providerState } from '../db/index.js';
import type { ProviderId } from '@arev/shared';

export class ProviderError extends Error {
  constructor(
    public readonly provider: ProviderId,
    message: string,
    public readonly status?: number,
    public readonly kind: 'network' | 'http' | 'quota' | 'parse' | 'timeout' = 'network',
  ) {
    super(message);
    this.name = 'ProviderError';
  }
}

interface BucketState {
  tokens: number;
  last: number;
}

const buckets = new Map<string, BucketState>();

/** Token bucket simple, partagé par processus. */
function takeToken(provider: ProviderId, perMinute: number): boolean {
  const now = Date.now();
  const capacity = Math.max(1, perMinute);
  const refillPerMs = capacity / 60_000;
  let b = buckets.get(provider);
  if (!b) {
    b = { tokens: capacity, last: now };
    buckets.set(provider, b);
  }
  b.tokens = Math.min(capacity, b.tokens + (now - b.last) * refillPerMs);
  b.last = now;
  if (b.tokens < 1) return false;
  b.tokens -= 1;
  return true;
}

export function rateLimitSnapshot(): Record<string, { tokens: number }> {
  const out: Record<string, { tokens: number }> = {};
  for (const [k, v] of buckets) out[k] = { tokens: Math.floor(v.tokens) };
  return out;
}

export interface FetchJsonOptions {
  provider: ProviderId;
  url: string;
  headers?: Record<string, string>;
  timeoutMs?: number;
  retries?: number;
  rateLimitPerMin: number;
  /** TTL de cache. 0 = pas de cache. */
  ttlMs?: number;
  /** Valeur renvoyée telle quelle si le fournisseur est injoignable et le cache expiré. */
  cacheKey?: string;
}

export interface CachedResult<T> {
  data: T;
  fromCache: boolean;
  fetchedAt: string;
  stale: boolean;
}

const DEFAULT_TIMEOUT = 8_000;

export async function fetchJson<T>(opts: FetchJsonOptions): Promise<CachedResult<T>> {
  const cacheKey = opts.cacheKey ?? `http:${opts.provider}:${opts.url}`;
  const ttl = opts.ttlMs ?? 0;

  if (ttl > 0) {
    const hit = cache.get<{ data: T; fetchedAt: string }>(cacheKey);
    if (hit) {
      const fresh = new Date(hit.expiresAt).getTime() > Date.now();
      return { data: hit.value.data, fromCache: true, fetchedAt: hit.value.fetchedAt, stale: !fresh && !hit.expiresAt };
    }
  }

  const attempts = (opts.retries ?? 1) + 1;
  let lastErr: ProviderError | null = null;

  for (let attempt = 0; attempt < attempts; attempt++) {
    if (!takeToken(opts.provider, opts.rateLimitPerMin)) {
      lastErr = new ProviderError(opts.provider, 'Local rate limit reached', 429, 'quota');
      break;
    }
    const started = Date.now();
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), opts.timeoutMs ?? DEFAULT_TIMEOUT);
    try {
      const res = await fetch(opts.url, {
        headers: { accept: 'application/json', 'user-agent': 'AREV/1.0 (+https://arev.finance)', ...opts.headers },
        signal: controller.signal,
      });
      clearTimeout(timer);
      const latency = Date.now() - started;
      if (!res.ok) {
        const kind = res.status === 429 ? 'quota' : 'http';
        const err = new ProviderError(opts.provider, `HTTP ${res.status}`, res.status, kind);
        providerState.record(opts.provider, false, latency, err.message);
        lastErr = err;
        if (res.status === 429 || res.status >= 500) {
          if (attempt < attempts - 1) await sleep(400 * (attempt + 1));
          continue;
        }
        // 4xx : inutile de réessayer.
        throw err;
      }
      const json = (await res.json()) as T;
      providerState.record(opts.provider, true, latency);
      const fetchedAt = new Date().toISOString();
      if (ttl > 0) cache.set(cacheKey, { data: json, fetchedAt }, ttl);
      return { data: json, fromCache: false, fetchedAt, stale: false };
    } catch (err) {
      clearTimeout(timer);
      if (err instanceof ProviderError) {
        if (err.kind === 'http' && err.status && err.status < 500) throw err;
        lastErr = err;
      } else {
        const aborted = (err as Error).name === 'AbortError';
        lastErr = new ProviderError(
          opts.provider,
          aborted ? 'Request timed out' : `Network error: ${(err as Error).message}`,
          0,
          aborted ? 'timeout' : 'network',
        );
        providerState.record(opts.provider, false, Date.now() - started, lastErr.message);
      }
      if (attempt < attempts - 1) await sleep(300 * (attempt + 1));
    }
  }

  // Repli sur cache expiré (signalé comme stale/fresh=false côté service).
  const stale = cache.get<{ data: T; fetchedAt: string }>(cacheKey);
  if (stale) {
    return { data: stale.value.data, fromCache: true, fetchedAt: stale.value.fetchedAt, stale: true };
  }
  throw lastErr ?? new ProviderError(opts.provider, 'Provider unavailable');
}

export async function fetchText(
  provider: ProviderId,
  url: string,
  opts: { timeoutMs?: number; ttlMs?: number; rateLimitPerMin?: number } = {},
): Promise<CachedResult<string>> {
  const cacheKey = `text:${provider}:${url}`;
  const ttl = opts.ttlMs ?? 0;
  if (ttl > 0) {
    const hit = cache.get<{ data: string; fetchedAt: string }>(cacheKey);
    if (hit && new Date(hit.expiresAt).getTime() > Date.now()) {
      return { data: hit.value.data, fromCache: true, fetchedAt: hit.value.fetchedAt, stale: false };
    }
  }
  if (!takeToken(provider, opts.rateLimitPerMin ?? 30)) {
    const hit = cache.get<{ data: string; fetchedAt: string }>(cacheKey);
    if (hit) return { data: hit.value.data, fromCache: true, fetchedAt: hit.value.fetchedAt, stale: true };
    throw new ProviderError(provider, 'Local rate limit reached', 429, 'quota');
  }
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), opts.timeoutMs ?? DEFAULT_TIMEOUT);
  const started = Date.now();
  try {
    const res = await fetch(url, {
      headers: { 'user-agent': 'AREV/1.0 (+https://arev.finance)', accept: 'application/rss+xml, application/xml, text/xml, */*' },
      signal: controller.signal,
    });
    clearTimeout(timer);
    if (!res.ok) {
      providerState.record(provider, false, Date.now() - started, `HTTP ${res.status}`);
      throw new ProviderError(provider, `HTTP ${res.status}`, res.status, 'http');
    }
    const text = await res.text();
    providerState.record(provider, true, Date.now() - started);
    const fetchedAt = new Date().toISOString();
    if (ttl > 0) cache.set(cacheKey, { data: text, fetchedAt }, ttl);
    return { data: text, fromCache: false, fetchedAt, stale: false };
  } catch (err) {
    clearTimeout(timer);
    if (err instanceof ProviderError) throw err;
    const aborted = (err as Error).name === 'AbortError';
    throw new ProviderError(provider, aborted ? 'Request timed out' : `Network error: ${(err as Error).message}`, 0, aborted ? 'timeout' : 'network');
  }
}

function sleep(ms: number): Promise<void> {
  return new Promise((r) => setTimeout(r, ms));
}

export const PROVIDER_META: Record<string, { label: string; docsUrl: string; configured: boolean }> = {
  coingecko: { label: 'CoinGecko', docsUrl: 'https://docs.coingecko.com/', configured: true },
  coinpaprika: { label: 'CoinPaprika', docsUrl: 'https://api.coinpaprika.com/', configured: true },
  geckoterminal: { label: 'GeckoTerminal', docsUrl: 'https://api.geckoterminal.com/docs', configured: true },
  defillama: { label: 'DefiLlama', docsUrl: 'https://defillama.com/docs/api', configured: true },
  binance: { label: 'Binance public', docsUrl: 'https://developers.binance.com/', configured: true },
  demo: { label: 'AREV demo dataset', docsUrl: '/docs/DATA.md', configured: config.seedDemo },
  'rss-feeds': { label: 'RSS news feeds', docsUrl: '/docs/DATA.md', configured: config.newsFeeds.length > 0 },
};
