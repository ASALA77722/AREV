import { Router } from 'express';
import { z } from 'zod';
import { HttpError, requireAuth, validate } from '../middleware.js';
import { getCandles, getCatalog, priceMap } from '../services/market.js';
import {
  benchmarkReturn,
  createPortfolio,
  executeTrade,
  getPortfolio,
  listPortfolios,
  PortfolioError,
  resetPortfolio,
  summarize,
  toCsv,
} from '../services/portfolio.js';
import { sql } from '../db/index.js';

export const portfolioRouter = Router();
portfolioRouter.use(requireAuth);

function mapTradeError(err: unknown): never {
  if (err instanceof PortfolioError) throw new HttpError(err.code === 'not_found' ? 404 : 422, err.code, err.message);
  throw err;
}

portfolioRouter.get('/', (req, res) => {
  res.json({ data: listPortfolios(req.session!.userId) });
});

portfolioRouter.post(
  '/',
  validate(
    z.object({
      name: z.string().min(1).max(60),
      initialCash: z.number().finite().min(0).max(1e12),
      feeBps: z.number().finite().min(0).max(500).optional(),
    }),
  ),
  (req, res) => {
    const { name, initialCash, feeBps } = req.body as { name: string; initialCash: number; feeBps?: number };
    const p = createPortfolio(req.session!.userId, name, initialCash, feeBps ?? 10);
    res.status(201).json({ data: p });
  },
);

portfolioRouter.get('/:id', async (req, res, next) => {
  try {
    const portfolio = getPortfolio(req.session!.userId, req.params.id);
    if (!portfolio) throw new HttpError(404, 'not_found', 'Portfolio not found.');
    const [{ prices, provenance }, catalog, candles] = await Promise.all([
      priceMap(),
      getCatalog({ maxPages: 1 }),
      getCandles('bitcoin', '1Y'),
    ]);
    const names = new Map(catalog.assets.map((a) => [a.id, { name: a.name, symbol: a.symbol }]));
    const summary = summarize(portfolio, names, prices, provenance);
    // Référence « buy & hold » BTC sur la même fenêtre : point de repère, jamais
    // une recommandation. Les bougies portent leur propre provenance.
    summary.benchmark = benchmarkReturn(candles.candles, portfolio.createdAt, 'bitcoin', 'BTC', candles.provenance);
    res.json({ data: summary, simulationOnly: true });
  } catch (e) {
    next(e);
  }
});

const tradeSchema = z.object({
  assetId: z.string().min(1).max(120),
  side: z.enum(['buy', 'sell']),
  quantity: z.number().finite().positive().max(1e18),
  note: z.string().max(200).optional(),
});

portfolioRouter.post('/:id/trade', validate(tradeSchema), async (req, res, next) => {
  try {
    const body = req.body as z.infer<typeof tradeSchema>;
    const catalog = await getCatalog({ maxPages: 1 });
    const asset = catalog.assets.find((a) => a.id === body.assetId || a.symbol.toLowerCase() === body.assetId.toLowerCase());
    if (!asset) throw new HttpError(404, 'asset_not_found', 'Unknown asset.');
    if (asset.quote?.price == null) throw new HttpError(409, 'price_unavailable', 'No price available for this asset; trade rejected.');
    try {
      const tx = executeTrade(req.session!.userId, req.params.id, {
        assetId: asset.id,
        symbol: asset.symbol,
        side: body.side,
        quantity: body.quantity,
        price: asset.quote.price,
        note: body.note,
      });
      res.status(201).json({ data: tx, simulationOnly: true, priceSource: asset.quote.provenance });
    } catch (err) {
      mapTradeError(err);
    }
  } catch (e) {
    next(e);
  }
});

portfolioRouter.post('/:id/reset', (req, res, next) => {
  try {
    const p = resetPortfolio(req.session!.userId, req.params.id);
    res.json({ data: p });
  } catch (err) {
    if (err instanceof PortfolioError) return next(new HttpError(404, err.code, err.message));
    next(err);
  }
});

portfolioRouter.get('/:id/export.csv', async (req, res, next) => {
  try {
    const portfolio = getPortfolio(req.session!.userId, req.params.id);
    if (!portfolio) throw new HttpError(404, 'not_found', 'Portfolio not found.');
    const [{ prices, provenance }, catalog] = await Promise.all([priceMap(), getCatalog({ maxPages: 1 })]);
    const names = new Map(catalog.assets.map((a) => [a.id, { name: a.name, symbol: a.symbol }]));
    const summary = summarize(portfolio, names, prices, provenance);
    res.setHeader('content-type', 'text/csv; charset=utf-8');
    res.setHeader('content-disposition', `attachment; filename="arev-portfolio-${portfolio.id}.csv"`);
    res.send(toCsv(summary));
  } catch (e) {
    next(e);
  }
});

/** Scénario de risque : impact d'une variation uniforme ou par actif. */
const scenarioSchema = z.object({
  shocks: z.record(z.number().finite().min(-99).max(1000)),
  label: z.string().max(80).optional(),
});

portfolioRouter.post('/:id/scenario', validate(scenarioSchema), async (req, res, next) => {
  try {
    const portfolio = getPortfolio(req.session!.userId, req.params.id);
    if (!portfolio) throw new HttpError(404, 'not_found', 'Portfolio not found.');
    const { shocks, label } = req.body as z.infer<typeof scenarioSchema>;
    const rows = sql.all<{ asset_id: string; quantity: number; avg_cost: number }>(
      'SELECT asset_id, quantity, avg_cost FROM positions WHERE portfolio_id = ?',
      portfolio.id,
    );
    const { prices } = await priceMap();
    let projected = portfolio.cash;
    const detail = rows.map((r) => {
      const price = prices.get(r.asset_id) ?? null;
      const shock = shocks[r.asset_id] ?? shocks['*'] ?? 0;
      const value = price != null ? price * r.quantity : null;
      const projectedValue = value != null ? value * (1 + shock / 100) : null;
      if (projectedValue != null) projected += projectedValue;
      return { assetId: r.asset_id, shockPct: shock, currentValue: value, projectedValue };
    });
    res.json({
      data: {
        label: label ?? 'Custom scenario',
        currentValue: portfolio.cash + detail.reduce((a, d) => a + (d.currentValue ?? 0), 0),
        projectedValue: projected,
        deltaPct:
          portfolio.initialCash > 0
            ? ((projected - (portfolio.cash + detail.reduce((a, d) => a + (d.currentValue ?? 0), 0))) /
                Math.max(1e-9, portfolio.cash + detail.reduce((a, d) => a + (d.currentValue ?? 0), 0))) *
              100
            : 0,
        detail,
        simulationOnly: true,
        disclaimer: 'Scenario simulation only. Past or hypothetical performance does not predict future returns.',
      },
    });
  } catch (e) {
    next(e);
  }
});
