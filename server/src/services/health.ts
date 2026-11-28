/** AREV — état des services exposé publiquement (page Statut, centre de support). */
import { config } from '../config.js';
import { providerState, sql } from '../db/index.js';
import { PROVIDER_META } from '../providers/http.js';

export function describeProviderHealth() {
  const states = providerState.all();
  const now = Date.now();
  const providers = Object.entries(PROVIDER_META).map(([id, meta]) => {
    const s = states[id];
    const ageMs = s?.lastSuccessAt ? now - new Date(s.lastSuccessAt).getTime() : null;
    const reachable = ageMs != null && ageMs < 5 * 60_000;
    return {
      id,
      label: meta.label,
      configured: meta.configured,
      reachable,
      lastSuccessAt: s?.lastSuccessAt ?? null,
      lastErrorAt: s?.lastErrorAt ?? null,
      lastError: s?.lastError ?? null,
      latencyMs: s?.latencyMs ?? null,
      freshnessMs: ageMs,
      docsUrl: meta.docsUrl,
    };
  });
  return {
    mode: config.dataMode,
    database: { ok: true, engine: 'SQLite (node:sqlite)', path: config.dbPath },
    providers,
    cacheEntries: sql.get<{ c: number }>('SELECT COUNT(*) as c FROM kv_cache')?.c ?? 0,
    uptimeSeconds: Math.round(process.uptime()),
    serverTime: new Date().toISOString(),
    disclaimer:
      'Provider reachability is measured from the AREV server. A provider may be reachable from your browser but not from this deployment.',
  };
}
