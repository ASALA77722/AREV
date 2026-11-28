/**
 * AREV — Portfolio Lab (100 % virtuel).
 * Aucun dépôt, retrait ou actif réel. Les transactions sont simulées à partir
 * du prix courant fourni par le service de marché, avec frais configurables.
 */
import type {
  PortfolioBenchmark, Portfolio, PortfolioSummary, PortfolioTransaction, Position, Provenance } from '@arev/shared';
import { sql } from '../db/index.js';
import { newId } from '../security/crypto.js';

export interface PortfolioRow {
  id: string;
  user_id: string;
  name: string;
  currency: string;
  cash: number;
  initial_cash: number;
  fee_bps: number;
  created_at: string;
}

export function toPortfolio(r: PortfolioRow): Portfolio {
  return {
    id: r.id,
    userId: r.user_id,
    name: r.name,
    currency: r.currency,
    cash: r.cash,
    initialCash: r.initial_cash,
    feeBps: r.fee_bps,
    createdAt: r.created_at,
    simulationOnly: true,
  };
}

export function listPortfolios(userId: string): Portfolio[] {
  return sql.all<PortfolioRow>('SELECT * FROM portfolios WHERE user_id = ? ORDER BY created_at ASC', userId).map(toPortfolio);
}

export function getPortfolio(userId: string, id: string): Portfolio | null {
  const row = sql.get<PortfolioRow>('SELECT * FROM portfolios WHERE id = ? AND user_id = ?', id, userId);
  return row ? toPortfolio(row) : null;
}

export function createPortfolio(userId: string, name: string, cash: number, feeBps = 10): Portfolio {
  const id = newId('pf');
  sql.run(
    'INSERT INTO portfolios (id, user_id, name, currency, cash, initial_cash, fee_bps, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
    id,
    userId,
    name,
    'USD',
    cash,
    cash,
    feeBps,
    new Date().toISOString(),
  );
  auditPortfolio(userId, 'portfolio.create', id, { name, cash });
  return getPortfolio(userId, id)!;
}

function auditPortfolio(userId: string, action: string, target: string, meta: unknown) {
  sql.run(
    'INSERT INTO audit_log (id, actor_id, actor_email, action, target, meta, ip, at) VALUES (?, ?, NULL, ?, ?, ?, NULL, ?)',
    `aud_${Math.random().toString(36).slice(2, 12)}`,
    userId,
    action,
    target,
    JSON.stringify(meta),
    new Date().toISOString(),
  );
}

export class PortfolioError extends Error {
  constructor(public code: string, message: string) {
    super(message);
  }
}

export interface TradeInput {
  assetId: string;
  symbol: string;
  side: 'buy' | 'sell';
  quantity: number;
  price: number;
  note?: string;
}

export function executeTrade(userId: string, portfolioId: string, input: TradeInput): PortfolioTransaction {
  const portfolio = getPortfolio(userId, portfolioId);
  if (!portfolio) throw new PortfolioError('not_found', 'Portfolio not found.');
  if (!Number.isFinite(input.quantity) || input.quantity <= 0) {
    throw new PortfolioError('invalid_quantity', 'Quantity must be a positive number.');
  }
  if (!Number.isFinite(input.price) || input.price <= 0) {
    throw new PortfolioError('invalid_price', 'Price unavailable for this asset.');
  }
  return sql.transaction(() => {
    const gross = input.quantity * input.price;
    const fee = Number(((gross * portfolio.feeBps) / 10_000).toFixed(8));
    const position = sql.get<{ quantity: number; avg_cost: number }>(
      'SELECT quantity, avg_cost FROM positions WHERE portfolio_id = ? AND asset_id = ?',
      portfolioId,
      input.assetId,
    );
    const now = new Date().toISOString();
    let total: number;
    if (input.side === 'buy') {
      total = gross + fee;
      if (total > portfolio.cash + 1e-9) {
        throw new PortfolioError('insufficient_cash', 'Insufficient virtual cash.');
      }
      sql.run('UPDATE portfolios SET cash = cash - ? WHERE id = ?', total, portfolioId);
      if (position) {
        const newQty = position.quantity + input.quantity;
        const newAvg = (position.avg_cost * position.quantity + gross) / newQty;
        sql.run(
          'UPDATE positions SET quantity = ?, avg_cost = ? WHERE portfolio_id = ? AND asset_id = ?',
          newQty,
          newAvg,
          portfolioId,
          input.assetId,
        );
      } else {
        sql.run(
          'INSERT INTO positions (portfolio_id, asset_id, quantity, avg_cost) VALUES (?, ?, ?, ?)',
          portfolioId,
          input.assetId,
          input.quantity,
          input.price,
        );
      }
    } else {
      if (!position || position.quantity < input.quantity - 1e-12) {
        throw new PortfolioError('insufficient_quantity', 'Not enough units to sell.');
      }
      total = gross - fee;
      sql.run('UPDATE portfolios SET cash = cash + ? WHERE id = ?', total, portfolioId);
      const remaining = position.quantity - input.quantity;
      if (remaining <= 1e-12) {
        sql.run('DELETE FROM positions WHERE portfolio_id = ? AND asset_id = ?', portfolioId, input.assetId);
      } else {
        sql.run(
          'UPDATE positions SET quantity = ? WHERE portfolio_id = ? AND asset_id = ?',
          remaining,
          portfolioId,
          input.assetId,
        );
      }
    }
    const txId = newId('tx');
    sql.run(
      `INSERT INTO portfolio_transactions (id, portfolio_id, asset_id, asset_symbol, side, quantity, price, fee, total, note, at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      txId,
      portfolioId,
      input.assetId,
      input.symbol,
      input.side,
      input.quantity,
      input.price,
      fee,
      total,
      input.note ?? null,
      now,
    );
    return {
      id: txId,
      portfolioId,
      assetId: input.assetId,
      assetSymbol: input.symbol,
      side: input.side,
      quantity: input.quantity,
      price: input.price,
      fee,
      total,
      at: now,
      note: input.note ?? null,
    };
  });
}

export function listTransactions(portfolioId: string, limit = 200): PortfolioTransaction[] {
  return sql
    .all<{
      id: string;
      portfolio_id: string;
      asset_id: string;
      asset_symbol: string;
      side: 'buy' | 'sell';
      quantity: number;
      price: number;
      fee: number;
      total: number;
      at: string;
      note: string | null;
    }>('SELECT * FROM portfolio_transactions WHERE portfolio_id = ? ORDER BY at DESC LIMIT ?', portfolioId, limit)
    .map((r) => ({
      id: r.id,
      portfolioId: r.portfolio_id,
      assetId: r.asset_id,
      assetSymbol: r.asset_symbol,
      side: r.side,
      quantity: r.quantity,
      price: r.price,
      fee: r.fee,
      total: r.total,
      at: r.at,
      note: r.note,
    }));
}

export function summarize(
  portfolio: Portfolio,
  names: Map<string, { name: string; symbol: string }>,
  prices: Map<string, number>,
  provenance: Provenance,
): PortfolioSummary {
  const rows = sql.all<{ asset_id: string; quantity: number; avg_cost: number }>(
    'SELECT asset_id, quantity, avg_cost FROM positions WHERE portfolio_id = ?',
    portfolio.id,
  );
  const transactions = listTransactions(portfolio.id);
  const positions: Position[] = rows.map((r) => {
    const meta = names.get(r.asset_id);
    const price = prices.get(r.asset_id) ?? null;
    const value = price != null ? price * r.quantity : null;
    const invested = r.avg_cost * r.quantity;
    const pnl = value != null ? value - invested : null;
    return {
      assetId: r.asset_id,
      symbol: meta?.symbol ?? r.asset_id.toUpperCase(),
      name: meta?.name ?? r.asset_id,
      quantity: r.quantity,
      avgCost: r.avg_cost,
      invested,
      price,
      value,
      pnl,
      pnlPct: pnl != null && invested > 0 ? (pnl / invested) * 100 : null,
      allocation: null,
    };
  });
  const positionsValue = positions.reduce((acc, p) => acc + (p.value ?? 0), 0);
  const totalValue = portfolio.cash + positionsValue;
  const invested = positions.reduce((acc, p) => acc + p.invested, 0);
  const pnl = totalValue - portfolio.initialCash;
  const feesPaid = transactions.reduce((acc, t) => acc + t.fee, 0);
  for (const p of positions) p.allocation = totalValue > 0 && p.value != null ? (p.value / totalValue) * 100 : null;
  return {
    portfolio,
    positions,
    cash: portfolio.cash,
    totalValue,
    invested,
    pnl,
    pnlPct: portfolio.initialCash > 0 ? (pnl / portfolio.initialCash) * 100 : 0,
    feesPaid,
    transactions,
    provenance,
  };
}

/**
 * Rendement « buy & hold » de la référence sur la fenêtre du portefeuille.
 * Calculé à partir de bougies réelles (ou synthétiques étiquetées) : aucune
 * valeur n'est inventée si la série est trop courte.
 */
export function benchmarkReturn(
  candles: { time: number; close: number }[],
  sinceIso: string,
  assetId: string,
  symbol: string,
  provenance: Provenance,
): PortfolioBenchmark {
  const since = new Date(sinceIso).getTime() / 1000;
  const window = candles.filter((c) => c.time >= since);
  // À défaut d'historique couvrant la création, on utilise la série disponible
  // et on l'indique via `since` (date réellement utilisée).
  const series = window.length > 1 ? window : candles;
  const first = series[0]?.close ?? null;
  const last = series[series.length - 1]?.close ?? null;
  return {
    assetId,
    symbol,
    returnPct: first && last ? ((last - first) / first) * 100 : null,
    samples: series.length,
    since: new Date((series[0]?.time ?? since) * 1000).toISOString(),
    provenance,
  };
}

export function resetPortfolio(userId: string, portfolioId: string): Portfolio {
  const p = getPortfolio(userId, portfolioId);
  if (!p) throw new PortfolioError('not_found', 'Portfolio not found.');
  sql.transaction(() => {
    sql.run('DELETE FROM positions WHERE portfolio_id = ?', portfolioId);
    sql.run('DELETE FROM portfolio_transactions WHERE portfolio_id = ?', portfolioId);
    sql.run('UPDATE portfolios SET cash = initial_cash WHERE id = ?', portfolioId);
  });
  auditPortfolio(userId, 'portfolio.reset', portfolioId, {});
  return getPortfolio(userId, portfolioId)!;
}

export function toCsv(summary: PortfolioSummary): string {
  const header = ['portfolio_id', 'asset_id', 'symbol', 'side', 'quantity', 'price', 'fee', 'total', 'at', 'note'];
  const rows = summary.transactions.map((t) => [
    t.portfolioId,
    t.assetId,
    t.assetSymbol,
    t.side,
    t.quantity,
    t.price,
    t.fee,
    t.total,
    t.at,
    (t.note ?? '').replace(/[",\n]/g, ' '),
  ]);
  const posHeader = ['asset_id', 'symbol', 'quantity', 'avg_cost', 'price', 'value', 'pnl', 'pnl_pct'];
  const posRows = summary.positions.map((p) => [
    p.assetId,
    p.symbol,
    p.quantity,
    p.avgCost,
    p.price ?? '',
    p.value ?? '',
    p.pnl ?? '',
    p.pnlPct ?? '',
  ]);
  const esc = (v: unknown) => `"${String(v).replace(/"/g, '""')}"`;
  return [
    '# AREV Portfolio Lab — SIMULATION ONLY. No real assets.',
    `# generated_at=${new Date().toISOString()} cash=${summary.cash} total_value=${summary.totalValue}`,
    '',
    '# Transactions',
    header.join(','),
    ...rows.map((r) => r.map(esc).join(',')),
    '',
    '# Positions',
    posHeader.join(','),
    ...posRows.map((r) => r.map(esc).join(',')),
  ].join('\n');
}
