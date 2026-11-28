/**
 * Remplace `fetch` par un serveur simulé qui répond à partir des fixtures
 * réelles capturées. Les routes inconnues renvoient un 404 JSON explicite afin
 * qu'un composant ne puisse pas passer en affichant une fausse donnée.
 */
import { vi } from 'vitest';
import { FIXTURES } from './fixtures';
import type { PublicUser } from '@arev/shared';

export const DEMO_USER: PublicUser = {
  id: 'usr_demo',
  email: 'demo@arev.finance',
  displayName: 'Demo',
  role: 'user',
  locale: 'en',
  theme: 'dark',
  accent: null,
  createdAt: '2026-01-01T00:00:00.000Z',
  emailVerified: true,
  twoFactorEnabled: false,
};

function normalise(url: string): string {
  const u = new URL(url, 'http://localhost');
  const entries = [...u.searchParams.entries()].sort(([a], [b]) => a.localeCompare(b));
  const search = entries.length ? `?${entries.map(([k, v]) => `${k}=${v}`).join('&')}` : '';
  return u.pathname + search;
}

const ORDERED = Object.keys(FIXTURES);

function lookup(path: string): unknown | undefined {
  if (path in FIXTURES) return FIXTURES[path];
  // Tolérance sur les paramètres: le catalogue est appelé avec des jeux variés.
  if (path.startsWith('/api/markets/assets?') || path === '/api/markets/assets') {
    return FIXTURES['/api/markets/assets?page=1&pageSize=250&sort=cap'];
  }
  const pathname = path.split('?')[0];
  if (pathname.startsWith('/api/markets/assets/') && pathname.endsWith('/candles')) {
    const isEth = pathname.includes('/ethereum/');
    return FIXTURES[`/api/markets/assets/${isEth ? 'ethereum' : 'bitcoin'}/candles?timeframe=90D`];
  }
  if (pathname.startsWith('/api/markets/assets/')) {
    const id = pathname.split('/')[4];
    const catalog = FIXTURES['/api/markets/assets?page=1&pageSize=250&sort=cap'] as { data: { items: { id: string }[] } };
    const direct = FIXTURES[`/api/markets/assets/${id}`];
    if (direct) return direct;
    const found = catalog.data.items.find((a) => a.id === id);
    if (found) return { data: found };
    return undefined;
  }
  if (path.startsWith('/api/news')) return FIXTURES['/api/news'];
  if (path.startsWith('/api/markets/radar')) return FIXTURES['/api/markets/radar'];
  return ORDERED.find((k) => k.split('?')[0] === path.split('?')[0]) ? FIXTURES[ORDERED.find((k) => k.split('?')[0] === path.split('?')[0])!] : undefined;
}

export interface MockOptions {
  user?: PublicUser | null;
  authenticated?: boolean;
  /** Routes supplémentaires (ex : /api/portfolio) à simuler. */
  extra?: Record<string, unknown>;
  /** Routes renvoyant une erreur. */
  failures?: Record<string, { status: number; code?: string; message?: string }>;
}

export const requestLog: { method: string; url: string }[] = [];

export function mockFetch(options: MockOptions = {}): void {
  const { user = null, authenticated = false, extra = {}, failures = {} } = options;
  requestLog.length = 0;
  vi.stubGlobal(
    'fetch',
    vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
      const method = (init?.method ?? 'GET').toUpperCase();
      const path = normalise(url);
      requestLog.push({ method, url: path });
      if (method !== 'GET') {
        const key = path;
        if (extra[key]) return json(extra[key], 200);
        return json({ data: { ok: true } }, 200);
      }
      const failure = failures[path] ?? failures[path.split('?')[0]];
      if (failure) {
        return json(
          { error: { code: failure.code ?? 'server_error', message: failure.message ?? 'Simulated failure' } },
          failure.status,
        );
      }
      if (path === '/api/auth/me') {
        // Contrat réel : /auth/me renvoie { user, csrfToken } ou data: null.
        return json(
          { data: authenticated ? { user: user ?? DEMO_USER, csrfToken: 'csrf-test-token', expiresAt: '2099-01-01T00:00:00.000Z' } : null },
          200,
        );
      }
      if (path === '/api/watchlist') return json({ data: [] }, 200);
      if (path === '/api/alerts') return json({ data: [] }, 200);
      if (path === '/api/portfolio') return json({ data: [] }, 200);
      if (path.startsWith('/api/support/tickets')) return json({ data: [] }, 200);
      const hit = extra[path] ?? lookup(path);
      if (hit === undefined) {
        return json({ error: { code: 'not_found', message: `No fixture for ${path}` } }, 404);
      }
      return json(hit, 200);
    }),
  );
}

function json(body: unknown, status: number): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  }) as unknown as Response;
}
