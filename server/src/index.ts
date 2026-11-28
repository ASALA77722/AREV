import { createApp } from './app.js';
import { config } from './config.js';
import { ensureAdminSeed, ensureDemoUser } from './services/auth.js';
import { cache } from './db/index.js';

async function main(): Promise<void> {
  ensureAdminSeed();
  if (config.seedDemo) await ensureDemoUser();

  const app = createApp();
  const server = app.listen(config.port, config.host, () => {
    console.log(`[arev] listening on http://${config.host}:${config.port} (mode=${config.dataMode})`);
    if (config.adminPasswordIsDefault) {
      console.warn('[arev] SECURITY: ADMIN_PASSWORD not set — using the documented default. Change it before exposing.');
    }
  });

  const shutdown = (signal: string) => {
    console.log(`[arev] ${signal} received, shutting down`);
    server.close(() => process.exit(0));
    setTimeout(() => process.exit(1), 8000).unref();
  };
  process.on('SIGTERM', () => shutdown('SIGTERM'));
  process.on('SIGINT', () => shutdown('SIGINT'));

  // Préchauffage du cache : évite une première requête lente.
  setTimeout(() => {
    void (async () => {
      try {
        const { getCatalog } = await import('./services/market.js');
        const c = await getCatalog({ maxPages: 1 });
        console.log(`[arev] catalog warmed: ${c.assets.length} assets (demo=${c.demo})`);
        cache.set('warmup', { at: new Date().toISOString() }, 60_000);
      } catch (err) {
        console.warn('[arev] warmup skipped:', (err as Error).message);
      }
    })();
  }, 500);
}

void main();
