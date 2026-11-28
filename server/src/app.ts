import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import express, { type Express } from 'express';
import { config } from './config.js';
import {
  csrfGuard,
  errorHandler,
  notFoundHandler,
  originGuard,
  purgeRateLimitBuckets,
  rateLimit,
  requestContext,
  securityHeaders,
  sessionMiddleware,
} from './middleware.js';
import { adminRouter } from './routes/admin.js';
import {
  authRouter,
  chartConfigRouter,
  newsFavRouter,
  profileRouter,
  watchlistRouter,
} from './routes/account.js';
import { intelligenceRouter } from './routes/intelligence.js';
import { alertsRouter, marketRouter } from './routes/market.js';
import { portfolioRouter } from './routes/portfolio.js';
import { supportRouter } from './routes/support.js';
import { purgeExpiredSessions } from './services/auth.js';
import { cache } from './db/index.js';

export function createApp(): Express {
  const app = express();
  app.set('trust proxy', config.trustProxy ? 1 : false);
  app.disable('x-powered-by');

  app.use(requestContext);
  app.use(securityHeaders);
  app.use(express.json({ limit: '256kb' }));
  app.use(express.urlencoded({ extended: false, limit: '64kb' }));
  app.use(sessionMiddleware);
  app.use(originGuard);

  // ── API ────────────────────────────────────────────────────────────────
  const api = express.Router();
  api.use(rateLimit('default'));
  api.use(csrfGuard);

  api.get('/health', (_req, res) => {
    res.json({
      data: {
        status: 'ok',
        uptime: Math.round(process.uptime()),
        time: new Date().toISOString(),
        dataMode: config.dataMode,
        /**
         * Empreinte du déploiement : permet de vérifier d'un `curl` quelle
         * version tourne réellement, au lieu de croire un tableau de bord.
         * Injectée à la construction (RENDER_GIT_COMMIT chez Render, sinon
         * `unknown`).
         */
        revision: config.revision,
        builtAt: config.builtAt,
      },
    });
  });

  api.use('/auth', authRouter);
  api.use('/profile', profileRouter);
  api.use('/watchlist', watchlistRouter);
  api.use('/news-favorites', newsFavRouter);
  api.use('/chart-configs', chartConfigRouter);
  api.use('/alerts', alertsRouter);
  api.use('/portfolio', portfolioRouter);
  api.use('/support', supportRouter);
  api.use('/admin', adminRouter);
  api.use('/intelligence', intelligenceRouter);
  api.use('/', marketRouter);

  app.use('/api', api);

  // ── Frontend statique (production) ─────────────────────────────────────
  const webDist = config.webDir;
  if (existsSync(webDist)) {
    app.use(
      express.static(webDist, {
        index: false,
        setHeaders(res, path) {
          if (/\.(js|css|woff2?|svg|png|jpg|webp)$/.test(path)) {
            res.setHeader('cache-control', 'public, max-age=31536000, immutable');
          }
        },
      }),
    );
    app.get(/^(?!\/api\/).*/, (_req, res) => {
      res.setHeader('cache-control', 'no-cache');
      res.sendFile(resolve(webDist, 'index.html'));
    });
  }

  app.use(notFoundHandler);
  app.use(errorHandler);

  // Entretien périodique.
  setInterval(() => {
    purgeExpiredSessions();
    purgeRateLimitBuckets();
    cache.purgeExpired();
  }, 10 * 60_000).unref();

  return app;
}
