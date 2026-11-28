/**
 * AREV — middlewares : identité de requête, sécurité, sessions, CSRF,
 * limitation de débit, validation et gestion centralisée des erreurs.
 */
import type { NextFunction, Request, Response } from 'express';
import { ZodError, type ZodSchema } from 'zod';
import { config } from './config.js';
import { audit } from './db/index.js';
import { isLocale, type MessageKey, type PublicUser } from '@arev/shared';
import { resolveSession, toPublicUser, type SessionContext } from './services/auth.js';
import { randomToken } from './security/crypto.js';

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      requestId: string;
      session?: SessionContext;
      user?: PublicUser;
      startedAt: number;
    }
  }
}

export class HttpError extends Error {
  constructor(
    public status: number,
    public code: string,
    message: string,
    public details?: unknown,
  ) {
    super(message);
  }
}

export function requestContext(req: Request, res: Response, next: NextFunction): void {
  req.requestId = randomToken(8);
  req.startedAt = Date.now();
  res.setHeader('x-request-id', req.requestId);
  next();
}

export function securityHeaders(_req: Request, res: Response, next: NextFunction): void {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'SAMEORIGIN');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('Permissions-Policy', 'geolocation=(), microphone=(), camera=()');
  res.setHeader('Cross-Origin-Opener-Policy', 'same-origin');
  // CSP : aucune ressource distante hormis les polices Google Fonts, qui sont
  // servies sur un domaine explicite. Les connect() restent limités à l'origine
  // (l'application n'appelle que des URL relatives /api).
  res.setHeader(
    'Content-Security-Policy',
    [
      "default-src 'self'",
      "script-src 'self'",
      // Les styles inline sont nécessaires : le thème et l'accent sont appliqués
      // par variables CSS inline (accent personnalisable par l'utilisateur).
      "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
      "font-src 'self' https://fonts.gstatic.com data:",
      "img-src 'self' data: blob: https:",
      "connect-src 'self'",
      "frame-ancestors 'self'",
      "base-uri 'self'",
      "form-action 'self'",
      "object-src 'none'",
    ].join('; '),
  );
  if (config.isProd) {
    res.setHeader('Strict-Transport-Security', 'max-age=15552000; includeSubDomains');
  }
  next();
}

/** Origine autorisée : même origine, proxys de prévisualisation, PUBLIC_URL. */
function isAllowedOrigin(origin: string | undefined, host: string | undefined): boolean {
  if (!origin) return true; // requêtes serveur-à-serveur / même origine sans Origin
  if (!host) return false;
  try {
    const o = new URL(origin);
    if (o.host === host) return true;
    // Prévisualisations E2B et tunnels *.e2b.app / *.arena.ai
    if (/(^|\.)e2b\.app$/.test(o.host)) return true;
    if (/(^|\.)arena\.ai$/.test(o.host)) return true;
    if (/^localhost(:\d+)?$/.test(o.host) || /^127\.0\.0\.1(:\d+)?$/.test(o.host)) return true;
    const pub = new URL(config.publicUrl);
    if (o.host === pub.host) return true;
    return false;
  } catch {
    return false;
  }
}

export function originGuard(req: Request, _res: Response, next: NextFunction): void {
  if (req.method === 'GET' || req.method === 'HEAD' || req.method === 'OPTIONS') return next();
  const origin = req.get('origin');
  if (!isAllowedOrigin(origin, req.get('host'))) {
    return next(new HttpError(403, 'bad_origin', 'Cross-origin request blocked.'));
  }
  next();
}

export function sessionMiddleware(req: Request, res: Response, next: NextFunction): void {
  const token = readCookie(req, config.cookieName);
  const session = resolveSession(token);
  if (session) {
    req.session = session;
    req.user = toPublicUser(session.user);
    // Reconduction glissante du cookie.
    res.setHeader(
      'set-cookie',
      serializeCookie(config.cookieName, token ?? '', {
        httpOnly: true,
        secure: config.cookieSecure,
        sameSite: 'Lax',
        maxAge: Math.floor(config.sessionTtlMs / 1000),
        path: '/',
      }),
    );
  }
  next();
}

export function readCookie(req: Request, name: string): string | undefined {
  const header = req.headers.cookie;
  if (!header) return undefined;
  for (const part of header.split(';')) {
    const [k, ...v] = part.trim().split('=');
    if (k === name) return decodeURIComponent(v.join('='));
  }
  return undefined;
}

export function serializeCookie(
  name: string,
  value: string,
  opts: { httpOnly?: boolean; secure?: boolean; sameSite?: 'Lax' | 'Strict' | 'None'; maxAge?: number; path?: string } = {},
): string {
  const parts = [`${name}=${encodeURIComponent(value)}`];
  parts.push(`Path=${opts.path ?? '/'}`);
  if (opts.maxAge != null) parts.push(`Max-Age=${opts.maxAge}`);
  if (opts.httpOnly) parts.push('HttpOnly');
  if (opts.secure) parts.push('Secure');
  parts.push(`SameSite=${opts.sameSite ?? 'Lax'}`);
  return parts.join('; ');
}

/** CSRF : vérifie le jeton d'en-tête contre celui de la session. */
export function csrfGuard(req: Request, _res: Response, next: NextFunction): void {
  if (['GET', 'HEAD', 'OPTIONS'].includes(req.method)) return next();
  if (!req.session) return next(); // routes publiques (login/register) protégées autrement
  const token = req.get('x-csrf-token');
  if (!token || token !== req.session.csrfToken) {
    return next(new HttpError(403, 'csrf_failed', 'Invalid or missing CSRF token.'));
  }
  next();
}

// ── Limitation de débit ────────────────────────────────────────────────────
const buckets = new Map<string, { count: number; resetAt: number }>();

export function rateLimit(scope: 'default' | 'auth' = 'default') {
  return (req: Request, res: Response, next: NextFunction): void => {
    const limit = !req.session
      ? scope === 'auth'
        ? config.rateLimit.authEndpoints
        : config.rateLimit.anonymous
      : config.rateLimit.authenticated;
    const identity = req.session?.userId ?? req.ip ?? 'anon';
    const key = `${scope}:${identity}`;
    const now = Date.now();
    let b = buckets.get(key);
    if (!b || b.resetAt < now) {
      b = { count: 0, resetAt: now + config.rateLimit.windowMs };
      buckets.set(key, b);
    }
    b.count += 1;
    res.setHeader('x-ratelimit-limit', String(limit));
    res.setHeader('x-ratelimit-remaining', String(Math.max(0, limit - b.count)));
    res.setHeader('x-ratelimit-reset', String(Math.ceil(b.resetAt / 1000)));
    if (b.count > limit) {
      res.setHeader('retry-after', String(Math.ceil((b.resetAt - now) / 1000)));
      res.status(429).json({
        error: { code: 'rate_limited', message: 'Too many requests. Please slow down.', requestId: req.requestId },
      });
      return;
    }
    next();
  };
}

export function purgeRateLimitBuckets(): void {
  const now = Date.now();
  for (const [k, v] of buckets) if (v.resetAt < now) buckets.delete(k);
}

// ── Autorisation ───────────────────────────────────────────────────────────
export function requireAuth(req: Request, _res: Response, next: NextFunction): void {
  if (!req.session) return next(new HttpError(401, 'unauthorized', 'Authentication required.'));
  next();
}

export function requireRole(...roles: string[]) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    if (!req.session) return next(new HttpError(401, 'unauthorized', 'Authentication required.'));
    if (!roles.includes(req.session.user.role)) {
      audit.log({
        actorId: req.session.user.id,
        actorEmail: req.session.user.email,
        action: 'authz.denied',
        target: req.path,
        ip: req.ip,
      });
      return next(new HttpError(403, 'forbidden', 'Insufficient permissions.'));
    }
    next();
  };
}

// ── Validation ─────────────────────────────────────────────────────────────
export function validate<T>(schema: ZodSchema<T>, source: 'body' | 'query' = 'body') {
  return (req: Request, _res: Response, next: NextFunction): void => {
    try {
      const parsed = schema.parse(source === 'body' ? req.body : req.query);
      if (source === 'body') req.body = parsed;
      else req.query = parsed as never;
      next();
    } catch (err) {
      if (err instanceof ZodError) {
        return next(new HttpError(422, 'validation_error', 'Invalid input.', err.flatten()));
      }
      next(err);
    }
  };
}

export function localeFrom(req: Request): ReturnType<typeof normalizeLocale> {
  const header = (req.get('accept-language') ?? '').split(',').map((s) => s.trim().split(';')[0].split('-')[0]);
  for (const candidate of header) if (isLocale(candidate)) return candidate;
  return 'en';
}

function normalizeLocale(v: string) {
  return isLocale(v) ? v : ('en' as const);
}

// ── Erreurs ────────────────────────────────────────────────────────────────
export function notFoundHandler(req: Request, res: Response): void {
  if (req.path.startsWith('/api/')) {
    res.status(404).json({ error: { code: 'not_found', message: 'Endpoint not found.', requestId: req.requestId } });
    return;
  }
  res.status(404);
  res.setHeader('content-type', 'text/html; charset=utf-8');
  res.send('<!doctype html><meta charset="utf-8"><title>404 — AREV</title><p>Not found</p>');
}

export function errorHandler(err: unknown, req: Request, res: Response, _next: NextFunction): void {
  const requestId = req.requestId;
  if (err instanceof HttpError) {
    res.status(err.status).json({ error: { code: err.code, message: err.message, details: err.details, requestId } });
    return;
  }
  if (err instanceof ZodError) {
    res.status(422).json({ error: { code: 'validation_error', message: 'Invalid input.', details: err.flatten(), requestId } });
    return;
  }
  const known = err as { code?: string; status?: number; message?: string };
  if (known?.code === 'SQLITE_CONSTRAINT_UNIQUE' || /UNIQUE constraint failed/.test(known?.message ?? '')) {
    res.status(409).json({ error: { code: 'conflict', message: 'This record already exists.', requestId } });
    return;
  }
  // Journalisation interne sans fuite de détail au client.
  console.error(`[arev][${requestId}]`, err);
  res.status(500).json({ error: { code: 'internal_error', message: 'Unexpected server error.', requestId } });
}

export type { MessageKey };
