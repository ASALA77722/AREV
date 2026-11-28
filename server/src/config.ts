/**
 * AREV — configuration.
 * Toutes les clés d'API restent côté serveur. Aucune n'est envoyée au client.
 */
import { existsSync, mkdirSync } from 'node:fs';
import { BUILD } from './build-info.js';
import { dirname, resolve } from 'node:path';

const REPO_ROOT = resolve(import.meta.dirname, '..', '..');

/**
 * Charge le premier `.env` trouvé. Les scripts npm du workspace démarrent le
 * serveur depuis `server/`, alors que le fichier vit à la racine du dépôt : on
 * regarde donc le répertoire courant *puis* la racine, sans jamais écraser une
 * variable déjà définie dans l'environnement.
 */
export function dotEnvCandidates(cwd: string = process.cwd(), root: string = REPO_ROOT): string[] {
  return [resolve(cwd, '.env'), resolve(root, '.env')];
}

function loadDotEnv(): void {
  const candidates = dotEnvCandidates();
  for (const path of candidates) {
    if (!existsSync(path)) continue;
    try {
      (process as unknown as { loadEnvFile: (p: string) => void }).loadEnvFile(path);
    } catch {
      /* fichier illisible : on continue avec l'environnement courant */
    }
    return;
  }
}

loadDotEnv();

const bool = (v: string | undefined, fallback = false): boolean => {
  if (v === undefined) return fallback;
  return ['1', 'true', 'yes', 'on'].includes(v.toLowerCase());
};

const int = (v: string | undefined, fallback: number): number => {
  const n = Number.parseInt(v ?? '', 10);
  return Number.isFinite(n) ? n : fallback;
};

const rootDir = REPO_ROOT;

export type DataMode = 'live' | 'demo' | 'hybrid';

export const config = {
  env: process.env.NODE_ENV ?? 'development',
  isProd: process.env.NODE_ENV === 'production',
  port: int(process.env.PORT, 4000),
  host: process.env.HOST ?? '0.0.0.0',
  rootDir,
  webDir: resolve(rootDir, 'web', 'dist'),
  dataDir: process.env.DATA_DIR ?? resolve(rootDir, 'data'),
  dbPath: process.env.DB_PATH ?? resolve(process.env.DATA_DIR ?? resolve(rootDir, 'data'), 'arev.db'),

  /**
   * live   : uniquement les fournisseurs externes. Sans réseau, les écrans
   *          affichent des états « indisponible » (comportement honnête).
   * demo   : jeu de démonstration synthétique, clairement étiqueté.
   * hybrid : tente le live, retombe sur la démo étiquetée (défaut).
   */
  dataMode: (process.env.DATA_MODE as DataMode | undefined) ?? 'hybrid',

  sessionSecret: process.env.SESSION_SECRET ?? '',
  sessionTtlMs: 1000 * 60 * 60 * 24 * 7,
  cookieName: 'arev_sid',
  cookieSecure: bool(process.env.COOKIE_SECURE, process.env.NODE_ENV === 'production'),
  trustProxy: bool(process.env.TRUST_PROXY, true),

  adminEmail: (process.env.ADMIN_EMAIL ?? 'admin@arev.finance').toLowerCase(),
  adminPassword: process.env.ADMIN_PASSWORD ?? 'Arev!Admin-2026',
  adminPasswordIsDefault: !process.env.ADMIN_PASSWORD,

  seedDemo: bool(process.env.SEED_DEMO, true),
  demoEmail: (process.env.DEMO_EMAIL ?? 'demo@arev.finance').toLowerCase(),
  demoPassword: process.env.DEMO_PASSWORD ?? 'Arev!Demo-2026',

  providers: {
    coingecko: {
      baseUrl: process.env.COINGECKO_BASE_URL ?? 'https://api.coingecko.com/api/v3',
      apiKey: process.env.COINGECKO_API_KEY ?? '',
      /** Plan public : ~30 appels/min. */
      rateLimitPerMin: int(process.env.COINGECKO_RATE_LIMIT, 25),
    },
    coinpaprika: {
      baseUrl: process.env.COINPAPRIKA_BASE_URL ?? 'https://api.coinpaprika.com/v1',
      apiKey: process.env.COINPAPRIKA_API_KEY ?? '',
      rateLimitPerMin: int(process.env.COINPAPRIKA_RATE_LIMIT, 60),
    },
    geckoterminal: {
      baseUrl: process.env.GECKOTERMINAL_BASE_URL ?? 'https://api.geckoterminal.com/api/v2',
      rateLimitPerMin: int(process.env.GECKOTERMINAL_RATE_LIMIT, 20),
    },
    defillama: {
      baseUrl: process.env.DEFILLAMA_BASE_URL ?? 'https://api.llama.fi',
      rateLimitPerMin: 60,
    },
    binance: {
      baseUrl: process.env.BINANCE_BASE_URL ?? 'https://api.binance.com',
      rateLimitPerMin: 60,
    },
  },

  newsFeeds: (process.env.NEWS_FEEDS ??
    [
      'https://www.coindesk.com/arc/outboundfeeds/rss/|CoinDesk',
      'https://cointelegraph.com/rss|Cointelegraph',
      'https://www.theblock.co/rss.xml|The Block',
      'https://decrypt.co/feed|Decrypt',
      'https://cryptoslate.com/feed/|CryptoSlate',
    ].join(','))
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean),

  cacheTtlMs: {
    quotes: int(process.env.TTL_QUOTES_MS, 60_000),
    catalog: int(process.env.TTL_CATALOG_MS, 120_000),
    global: int(process.env.TTL_GLOBAL_MS, 90_000),
    candles: int(process.env.TTL_CANDLES_MS, 300_000),
    news: int(process.env.TTL_NEWS_MS, 600_000),
    events: int(process.env.TTL_EVENTS_MS, 3_600_000),
    providers: int(process.env.TTL_PROVIDER_HEALTH_MS, 30_000),
  },

  rateLimit: {
    windowMs: 60_000,
    anonymous: int(process.env.RATE_LIMIT_ANON, 300),
    authenticated: int(process.env.RATE_LIMIT_AUTH, 900),
    authEndpoints: int(process.env.RATE_LIMIT_AUTH_ENDPOINTS, 12),
  },

  /**
   * Révision déployée : Render expose `RENDER_GIT_COMMIT`. Utilisée par
   * `/api/health` pour identifier sans ambiguïté le code réellement en ligne.
   */
  revision: (process.env.RENDER_GIT_COMMIT ?? process.env.GIT_COMMIT ?? BUILD.revision).slice(0, 7),
  builtAt: process.env.BUILD_TIME ?? BUILD.builtAt,

  /** Adresse publique utilisée dans les documents et exports. */
  publicUrl: resolvePublicUrl(process.env),
} as const;

/**
 * Adresse publique, y compris quand l'hébergeur la fournit lui-même :
 * Render expose `RENDER_EXTERNAL_URL`, Fly.io `FLY_APP_NAME`. Sans cela,
 * l'origin guard refuserait les requêtes de l'URL publique.
 */
export function resolvePublicUrl(env: NodeJS.ProcessEnv): string {
  if (env.PUBLIC_URL) return env.PUBLIC_URL;
  if (env.RENDER_EXTERNAL_URL) return env.RENDER_EXTERNAL_URL.replace(/\/+$/, '');
  if (env.FLY_APP_NAME) return `https://${env.FLY_APP_NAME}.fly.dev`;
  return 'http://localhost:4000';
}

export function ensureDataDir(): void {
  const dir = dirname(config.dbPath);
  if (!existsSync(dir)) mkdirSync(dir, { recursive: true });
}

export const hasProviderCredential = {
  coingecko: Boolean(config.providers.coingecko.apiKey),
  coinpaprika: Boolean(config.providers.coinpaprika.apiKey),
};
