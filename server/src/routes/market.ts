import { Router } from 'express';
import { z } from 'zod';
import { SQLITE_SAFE_ID } from '../util.js';
import type { EconomicEvent, RadarSignal } from '@arev/shared';
import { config } from '../config.js';
import { sql } from '../db/index.js';
import { HttpError, requireAuth, validate } from '../middleware.js';
import { demoSignals, demoWhales, isNewAsset } from '../providers/demo-data.js';
import { providerState } from '../db/index.js';
import { PROVIDER_META } from '../providers/http.js';
import { getEvents } from '../services/events.js';
import { getAsset, getCandles, getCatalog, getGlobal } from '../services/market.js';
import { getNews } from '../services/news.js';
import { alignedReturns, correlation, annualizedVolatility, trendAnalysis, volumeAnomaly } from '../services/analytics.js';
import { newId } from '../security/crypto.js';

export const marketRouter = Router();

marketRouter.get('/markets/global', async (_req, res, next) => {
  try {
    const { global, demo } = await getGlobal();
    res.json({ data: global, demo, provenance: global.provenance });
  } catch (e) {
    next(e);
  }
});

const catalogQuery = z.object({
  q: z.string().max(120).optional(),
  network: z.string().max(60).optional(),
  category: z.string().max(60).optional(),
  verification: z.enum(['verified', 'unverified', 'insufficient']).optional(),
  sort: z.enum(['cap', 'volume', 'price', 'change', 'rank', 'name']).optional(),
  dir: z.enum(['asc', 'desc']).optional(),
  page: z.coerce.number().int().min(1).max(10_000).optional(),
  pageSize: z.coerce.number().int().min(1).max(250).optional(),
});

marketRouter.get('/markets/assets', async (req, res, next) => {
  try {
    const params = catalogQuery.parse(req.query);
    const catalog = await getCatalog();
    const { filterCatalog } = await import('../services/market.js');
    // `q` (paramètre HTTP) alimente `query` (option de filtrage).
    const page = filterCatalog(catalog.assets, { ...params, query: params.q });
    res.json({ data: page, provenance: catalog.provenance, demo: catalog.demo });
  } catch (e) {
    next(e);
  }
});

marketRouter.get('/markets/assets/:id', async (req, res, next) => {
  try {
    const { asset, demo } = await getAsset(req.params.id);
    if (!asset) throw new HttpError(404, 'asset_not_found', 'Asset not found in any provider.');
    res.json({ data: asset, demo });
  } catch (e) {
    next(e);
  }
});

const timeframeQuery = z.object({
  timeframe: z.enum(['1H', '24H', '7D', '30D', '90D', '1Y', 'ALL']).default('24H'),
});

marketRouter.get('/markets/assets/:id/candles', async (req, res, next) => {
  try {
    const { timeframe } = timeframeQuery.parse(req.query);
    const series = await getCandles(req.params.id, timeframe);
    res.json({ data: series });
  } catch (e) {
    next(e);
  }
});

marketRouter.get('/markets/radar', async (req, res, next) => {
  try {
    const catalog = await getCatalog({ maxPages: 2 });
    let signals: RadarSignal[];
    if (catalog.demo) {
      signals = demoSignals(catalog.assets);
    } else {
      // En mode live : signaux calculés sur les séries réelles de 24 h.
      const top = catalog.assets.slice(0, 20);
      const results = await Promise.allSettled(top.map((a) => getCandles(a.id, '24H')));
      signals = [];
      for (let i = 0; i < top.length; i++) {
        const r = results[i];
        if (r.status !== 'fulfilled') continue;
        const { draftSignals } = await import('../services/analytics.js');
        signals.push(
          ...draftSignals({
            assetId: top[i].id,
            assetName: top[i].name,
            assetSymbol: top[i].symbol,
            candles: r.value.candles,
            provenance: r.value.provenance,
          }),
        );
      }
      if (signals.length === 0) signals = demoSignals(catalog.assets);
    }
    // Ajoute l'étiquette « nouvel actif » détectée sur le catalogue.
    for (const a of catalog.assets.filter((x) => isNewAsset(x.symbol)).slice(0, 8)) {
      signals.push({
        id: `sig-new-${a.id}`,
        kind: 'new_asset',
        assetId: a.id,
        assetName: a.name,
        assetSymbol: a.symbol,
        observedValue: 1,
        comparisonValue: 0,
        metric: 'first_seen',
        window: 'listing',
        at: new Date(Date.now() - 3600_000).toISOString(),
        confidence: 'medium',
        provenance: catalog.provenance,
      });
    }
    const kind = req.query.kind as string | undefined;
    if (kind) signals = signals.filter((s) => s.kind === kind);
    res.json({ data: signals.slice(0, 100), demo: catalog.demo });
  } catch (e) {
    next(e);
  }
});

marketRouter.get('/news', async (req, res, next) => {
  try {
    const { items, demo, fetchedAt } = await getNews(req.query.refresh === '1');
    const category = req.query.category as string | undefined;
    const search = (req.query.q as string | undefined)?.toLowerCase();
    let filtered = items;
    if (category && category !== 'all') filtered = filtered.filter((n) => n.categories.includes(category));
    if (search) {
      filtered = filtered.filter(
        (n) => n.title.toLowerCase().includes(search) || n.summary.toLowerCase().includes(search),
      );
    }
    res.json({
      data: filtered,
      provenance: { source: demo ? 'demo' : 'arev', fetchedAt, status: demo ? 'synthetic' : 'live', synthetic: demo },
      demo,
      categories: [...new Set(items.flatMap((n) => n.categories))].sort(),
    });
  } catch (e) {
    next(e);
  }
});

marketRouter.get('/events', (_req, res, next) => {
  try {
    const { events, provenance } = getEvents();
    res.json({ data: events satisfies EconomicEvent[], provenance, demo: provenance.synthetic === true });
  } catch (e) {
    next(e);
  }
});

marketRouter.get('/whales', async (req, res, next) => {
  try {
    const network = req.query.network as string | undefined;
    const minValue = Number(req.query.minValue ?? 0);
    const all = demoWhales(30);
    const items = all.filter((w) => (!network || w.network === network) && (w.valueUsd ?? 0) >= minValue);
    res.json({
      data: items,
      provenance: { source: 'demo', fetchedAt: new Date().toISOString(), status: 'synthetic', synthetic: true },
      demo: true,
      note: 'Whale Tracker requires a paid on-chain data provider. Values shown are demo data.',
    });
  } catch (e) {
    next(e);
  }
});

marketRouter.get('/providers', (_req, res) => {
  const states = providerState.all();
  const now = Date.now();
  const health = Object.entries(PROVIDER_META).map(([id, meta]) => {
    const s = states[id];
    const fresh = s?.lastSuccessAt ? now - new Date(s.lastSuccessAt).getTime() < 5 * 60_000 : false;
    return {
      id,
      label: meta.label,
      configured: meta.configured,
      reachable: fresh,
      lastSuccessAt: s?.lastSuccessAt ?? null,
      lastErrorAt: s?.lastErrorAt ?? null,
      lastError: s?.lastError ?? null,
      latencyMs: s?.latencyMs ?? null,
      docsUrl: meta.docsUrl,
    };
  });
  res.json({
    data: health,
    mode: config.dataMode,
    note:
      config.dataMode === 'demo'
        ? 'Demo mode: all market figures are synthetic and labelled.'
        : 'Live mode: figures come from external providers. Unavailable figures are never invented.',
  });
});

const compareQuery = z.object({ ids: z.string().min(1).max(400), timeframe: z.enum(['7D', '30D', '90D', '1Y']).default('30D') });

marketRouter.get('/compare', async (req, res, next) => {
  try {
    const { ids, timeframe } = compareQuery.parse(req.query);
    const list = ids.split(',').map((s) => s.trim()).filter(Boolean).slice(0, 10);
    if (list.length === 0) throw new HttpError(422, 'validation_error', 'At least one asset id is required.');
    const results = await Promise.all(
      list.map(async (id) => {
        const [{ asset }, series] = await Promise.all([getAsset(id), getCandles(id, timeframe)]);
        if (!asset) return null;
        const closes = series.candles.map((c) => c.close);
        const first = closes[0];
        const last = closes.at(-1);
        return {
          asset,
          series: series.candles,
          provenance: series.provenance,
          metrics: {
            performance: first && last ? ((last - first) / first) * 100 : null,
            volatility: annualizedVolatility(series.candles),
            volumeAnomaly: volumeAnomaly(series.candles),
            trend: trendAnalysis(series.candles),
          },
        };
      }),
    );
    const items = results.filter((r): r is NonNullable<typeof r> => r != null);
    // Matrice de corrélation des rendements alignés.
    const matrix: { a: string; b: string; correlation: number | null }[] = [];
    for (let i = 0; i < items.length; i++) {
      for (let j = i + 1; j < items.length; j++) {
        const { a, b } = alignedReturns(items[i].series, items[j].series);
        matrix.push({ a: items[i].asset.id, b: items[j].asset.id, correlation: correlation(a, b) });
      }
    }
    res.json({ data: { items, matrix, timeframe } });
  } catch (e) {
    next(e);
  }
});

// ── Alertes ────────────────────────────────────────────────────────────────
export const alertsRouter = Router();

alertsRouter.get('/', requireAuth, (req, res) => {
  const rows = sql.all<{
    id: string;
    asset_id: string | null;
    kind: string;
    threshold: number;
    active: number;
    note: string | null;
    created_at: string;
    triggered_at: string | null;
  }>('SELECT * FROM alerts WHERE user_id = ? ORDER BY created_at DESC', req.session!.userId);
  res.json({
    data: rows.map((r) => ({
      id: r.id,
      userId: req.session!.userId,
      assetId: r.asset_id,
      kind: r.kind,
      threshold: r.threshold,
      active: Boolean(r.active),
      createdAt: r.created_at,
      triggeredAt: r.triggered_at,
      note: r.note,
    })),
  });
});

const alertSchema = z.object({
  assetId: z.string().max(80).regex(SQLITE_SAFE_ID).optional().nullable(),
  kind: z.enum(['price_above', 'price_below', 'change_24h_above', 'change_24h_below', 'volume_above', 'radar_signal']),
  threshold: z.number().finite(),
  note: z.string().max(200).optional().nullable(),
});

alertsRouter.post('/', requireAuth, validate(alertSchema), (req, res) => {
  const body = req.body as z.infer<typeof alertSchema>;
  const id = newId('alert');
  sql.run(
    'INSERT INTO alerts (id, user_id, asset_id, kind, threshold, active, note, created_at) VALUES (?, ?, ?, ?, ?, 1, ?, ?)',
    id,
    req.session!.userId,
    body.assetId ?? null,
    body.kind,
    body.threshold,
    body.note ?? null,
    new Date().toISOString(),
  );
  res.status(201).json({ data: { id } });
});

alertsRouter.delete('/:id', requireAuth, (req, res) => {
  const result = sql.run('DELETE FROM alerts WHERE id = ? AND user_id = ?', req.params.id, req.session!.userId);
  if (result.changes === 0) throw new HttpError(404, 'not_found', 'Alert not found.');
  res.json({ data: { ok: true } });
});

alertsRouter.get('/evaluate', requireAuth, async (req, res, next) => {
  try {
    const rows = sql.all<{
      id: string;
      asset_id: string | null;
      kind: string;
      threshold: number;
      triggered_at: string | null;
    }>('SELECT * FROM alerts WHERE user_id = ? AND active = 1', req.session!.userId);
    const catalog = await getCatalog({ maxPages: 1 });
    const triggered: { id: string; assetId: string | null; kind: string; threshold: number; observed: number; at: string }[] = [];
    for (const row of rows) {
      const asset = row.asset_id ? catalog.assets.find((a) => a.id === row.asset_id) : null;
      const quote = asset?.quote;
      if (!quote) continue;
      let hit = false;
      let observed = 0;
      switch (row.kind) {
        case 'price_above':
          observed = quote.price ?? 0;
          hit = observed > row.threshold;
          break;
        case 'price_below':
          observed = quote.price ?? 0;
          hit = observed > 0 && observed < row.threshold;
          break;
        case 'change_24h_above':
          observed = quote.change24h ?? 0;
          hit = observed > row.threshold;
          break;
        case 'change_24h_below':
          observed = quote.change24h ?? 0;
          hit = observed < row.threshold;
          break;
        case 'volume_above':
          observed = quote.volume24h ?? 0;
          hit = observed > row.threshold;
          break;
        default:
          break;
      }
      if (hit) {
        triggered.push({ id: row.id, assetId: row.asset_id, kind: row.kind, threshold: row.threshold, observed, at: new Date().toISOString() });
        if (!row.triggered_at) {
          sql.run('UPDATE alerts SET triggered_at = ? WHERE id = ?', new Date().toISOString(), row.id);
        }
      }
    }
    res.json({ data: triggered, demo: catalog.demo });
  } catch (e) {
    next(e);
  }
});
