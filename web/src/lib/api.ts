/**
 * AREV — client API typé.
 * Toutes les URL sont relatives (`/api/...`) : le navigateur n'appelle jamais
 * une adresse interne. Le jeton CSRF est mémorisé en mémoire (jamais en
 * localStorage) et joint aux mutations.
 */
import type { ApiErrorBody } from '@arev/shared';

export class ApiError extends Error {
  constructor(
    public status: number,
    public code: string,
    message: string,
    public details?: unknown,
    public requestId?: string,
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

let csrfToken: string | null = null;

export function setCsrfToken(token: string | null): void {
  csrfToken = token;
}

export function getCsrfToken(): string | null {
  return csrfToken;
}

interface RequestOptions {
  method?: 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE';
  body?: unknown;
  signal?: AbortSignal;
  /** Traiter une 401 comme un état normal (session expirée). */
  allowUnauthorized?: boolean;
  timeoutMs?: number;
}

async function request<T>(path: string, opts: RequestOptions = {}): Promise<T> {
  const method = opts.method ?? 'GET';
  const headers: Record<string, string> = { accept: 'application/json' };
  if (opts.body !== undefined) headers['content-type'] = 'application/json';
  if (method !== 'GET' && csrfToken) headers['x-csrf-token'] = csrfToken;

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), opts.timeoutMs ?? 20_000);
  if (opts.signal) {
    opts.signal.addEventListener('abort', () => controller.abort(), { once: true });
  }

  let res: Response;
  try {
    res = await fetch(path, {
      method,
      headers,
      credentials: 'same-origin',
      body: opts.body === undefined ? undefined : JSON.stringify(opts.body),
      signal: controller.signal,
    });
  } catch (err) {
    clearTimeout(timeout);
    if ((err as Error).name === 'AbortError') {
      throw new ApiError(0, 'timeout', 'The request timed out. Check your connection and retry.');
    }
    throw new ApiError(0, 'network', 'Network unavailable. Some data may be unavailable until you reconnect.');
  }
  clearTimeout(timeout);

  const contentType = res.headers.get('content-type') ?? '';
  if (!res.ok) {
    let body: ApiErrorBody | null = null;
    if (contentType.includes('application/json')) {
      try {
        body = (await res.json()) as ApiErrorBody;
      } catch {
        body = null;
      }
    }
    if (res.status === 401 && opts.allowUnauthorized) {
      throw new ApiError(401, 'unauthorized', 'Not authenticated');
    }
    throw new ApiError(
      res.status,
      body?.error.code ?? `http_${res.status}`,
      body?.error.message ?? `Request failed (${res.status})`,
      body?.error.details,
      body?.error.requestId,
    );
  }
  if (res.status === 204) return undefined as T;
  if (contentType.includes('text/csv') || contentType.includes('application/json') === false) {
    return (await res.text()) as unknown as T;
  }
  return (await res.json()) as T;
}

export interface Envelope<T> {
  data: T;
  provenance?: import('@arev/shared').Provenance;
  demo?: boolean;
  note?: string;
  categories?: string[];
}

export const api = {
  get: <T>(path: string, opts?: Omit<RequestOptions, 'method' | 'body'>) => request<T>(path, { ...opts, method: 'GET' }),
  post: <T>(path: string, body?: unknown, opts?: Omit<RequestOptions, 'method' | 'body'>) =>
    request<T>(path, { ...opts, method: 'POST', body }),
  patch: <T>(path: string, body?: unknown) => request<T>(path, { method: 'PATCH', body }),
  put: <T>(path: string, body?: unknown) => request<T>(path, { method: 'PUT', body }),
  del: <T>(path: string, body?: unknown) => request<T>(path, { method: 'DELETE', body }),
};

/** Télécharge un fichier protégé (export CSV/JSON) en respectant la session. */
export async function downloadFile(path: string, fallbackName: string): Promise<void> {
  const res = await fetch(path, { credentials: 'same-origin' });
  if (!res.ok) throw new ApiError(res.status, 'download_failed', 'Download failed.');
  const blob = await res.blob();
  const disposition = res.headers.get('content-disposition') ?? '';
  const match = disposition.match(/filename="?([^";]+)"?/);
  const name = match?.[1] ?? fallbackName;
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

/** Construit une query string en ignorant les valeurs vides. */
export function qs(params: object): string {
  const search = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) {
    if (v === undefined || v === null || v === '') continue;
    search.set(k, String(v));
  }
  const s = search.toString();
  return s ? `?${s}` : '';
}
