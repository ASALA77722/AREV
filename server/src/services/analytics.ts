/**
 * AREV — moteur d'analyse explicable.
 * Chaque indicateur est calculé à partir de la série fournie par le service de
 * marché (réelle si disponible, sinon démonstration étiquetée). Le résultat
 * expose la méthode et les données d'entrée : aucune boîte noire, aucune
 * prédiction présentée comme certaine.
 */
import type { Candle, RadarSignal, Provenance } from '@arev/shared';

export function sma(values: number[], period: number): (number | null)[] {
  if (!Number.isFinite(period) || period < 1) throw new RangeError('sma: period must be a positive integer');
  const out: (number | null)[] = [];
  let sum = 0;
  for (let i = 0; i < values.length; i++) {
    sum += values[i];
    if (i >= period) sum -= values[i - period];
    out.push(i >= period - 1 ? sum / period : null);
  }
  return out;
}

export function ema(values: number[], period: number): (number | null)[] {
  if (!Number.isFinite(period) || period < 1) throw new RangeError('ema: period must be a positive integer');
  const k = 2 / (period + 1);
  const out: (number | null)[] = [];
  let prev: number | null = null;
  for (let i = 0; i < values.length; i++) {
    if (i < period - 1) {
      out.push(null);
      continue;
    }
    if (prev === null) {
      const seed = values.slice(0, period).reduce((a, b) => a + b, 0) / period;
      prev = seed;
      out.push(seed);
      continue;
    }
    prev = values[i] * k + prev * (1 - k);
    out.push(prev);
  }
  return out;
}

export function rsi(values: number[], period = 14): (number | null)[] {
  const out: (number | null)[] = new Array(values.length).fill(null);
  if (values.length <= period) return out;
  let gain = 0;
  let loss = 0;
  for (let i = 1; i <= period; i++) {
    const d = values[i] - values[i - 1];
    if (d >= 0) gain += d;
    else loss -= d;
  }
  let avgGain = gain / period;
  let avgLoss = loss / period;
  out[period] = avgLoss === 0 ? 100 : 100 - 100 / (1 + avgGain / avgLoss);
  for (let i = period + 1; i < values.length; i++) {
    const d = values[i] - values[i - 1];
    const g = d > 0 ? d : 0;
    const l = d < 0 ? -d : 0;
    avgGain = (avgGain * (period - 1) + g) / period;
    avgLoss = (avgLoss * (period - 1) + l) / period;
    out[i] = avgLoss === 0 ? 100 : 100 - 100 / (1 + avgGain / avgLoss);
  }
  return out;
}

export function macd(values: number[], fast = 12, slow = 26, signal = 9): {
  macd: (number | null)[];
  signal: (number | null)[];
  histogram: (number | null)[];
} {
  const emaFast = ema(values, fast);
  const emaSlow = ema(values, slow);
  const macdLine = values.map((_, i) =>
    emaFast[i] != null && emaSlow[i] != null ? (emaFast[i] as number) - (emaSlow[i] as number) : null,
  );
  const valid = macdLine.filter((v): v is number => v != null);
  const signalValid = ema(valid, signal);
  const offset = macdLine.findIndex((v) => v != null);
  const signalLine: (number | null)[] = new Array(values.length).fill(null);
  for (let i = 0; i < signalValid.length; i++) {
    const idx = offset + i;
    if (idx >= 0 && idx < signalLine.length) signalLine[idx] = signalValid[i];
  }
  const histogram = macdLine.map((v, i) =>
    v != null && signalLine[i] != null ? v - (signalLine[i] as number) : null,
  );
  return { macd: macdLine, signal: signalLine, histogram };
}

export function bollinger(values: number[], period = 20, mult = 2): {
  upper: (number | null)[];
  middle: (number | null)[];
  lower: (number | null)[];
} {
  const middle = sma(values, period);
  const upper: (number | null)[] = [];
  const lower: (number | null)[] = [];
  for (let i = 0; i < values.length; i++) {
    if (i < period - 1 || middle[i] == null) {
      upper.push(null);
      lower.push(null);
      continue;
    }
    const slice = values.slice(i - period + 1, i + 1);
    const mean = middle[i] as number;
    const variance = slice.reduce((a, v) => a + (v - mean) ** 2, 0) / period;
    const sd = Math.sqrt(variance);
    upper.push(mean + mult * sd);
    lower.push(mean - mult * sd);
  }
  return { upper, middle, lower };
}

/** VWAP cumulatif (typique (H+L+C)/3 pondéré par le volume). */
export function vwap(candles: Candle[]): (number | null)[] {
  let cumPV = 0;
  let cumV = 0;
  return candles.map((c) => {
    const typical = (c.high + c.low + c.close) / 3;
    cumPV += typical * (c.volume || 0);
    cumV += c.volume || 0;
    return cumV > 0 ? cumPV / cumV : null;
  });
}

export function logReturns(values: number[]): number[] {
  const out: number[] = [];
  for (let i = 1; i < values.length; i++) {
    if (values[i - 1] > 0 && values[i] > 0) out.push(Math.log(values[i] / values[i - 1]));
  }
  return out;
}

export function stdev(values: number[]): number {
  if (values.length < 2) return 0;
  const mean = values.reduce((a, b) => a + b, 0) / values.length;
  const variance = values.reduce((a, v) => a + (v - mean) ** 2, 0) / (values.length - 1);
  return Math.sqrt(variance);
}

/** Volatilité annualisée, exprimée en %. */
export function annualizedVolatility(candles: Candle[]): number | null {
  if (candles.length < 5) return null;
  const rets = logReturns(candles.map((c) => c.close));
  if (rets.length < 3) return null;
  const stepSeconds = candles.length > 1 ? candles[1].time - candles[0].time : 86400;
  const periodsPerYear = (365 * 24 * 3600) / Math.max(60, stepSeconds);
  return stdev(rets) * Math.sqrt(periodsPerYear) * 100;
}

export function correlation(a: number[], b: number[]): number | null {
  const n = Math.min(a.length, b.length);
  if (n < 5) return null;
  const av = a.slice(-n);
  const bv = b.slice(-n);
  const ma = av.reduce((x, y) => x + y, 0) / n;
  const mb = bv.reduce((x, y) => x + y, 0) / n;
  let num = 0;
  let da = 0;
  let db = 0;
  for (let i = 0; i < n; i++) {
    const x = av[i] - ma;
    const y = bv[i] - mb;
    num += x * y;
    da += x * x;
    db += y * y;
  }
  if (da === 0 || db === 0) return null;
  return num / Math.sqrt(da * db);
}

/** Alignements de séries par horodatage (indispensable pour la corrélation). */
export function alignedReturns(
  left: Candle[],
  right: Candle[],
): { a: number[]; b: number[] } {
  const mapRight = new Map(right.map((c) => [c.time, c.close]));
  const alignedLeft: number[] = [];
  const alignedRight: number[] = [];
  for (const c of left) {
    const r = mapRight.get(c.time);
    if (r != null) {
      alignedLeft.push(c.close);
      alignedRight.push(r);
    }
  }
  return { a: logReturns(alignedLeft), b: logReturns(alignedRight) };
}

export type TrendLabel = 'strong_up' | 'up' | 'sideways' | 'down' | 'strong_down';

export interface TrendAnalysis {
  label: TrendLabel;
  slopePct: number;
  priceVsSma50: number | null;
  priceVsSma200: number | null;
  method: string;
  sampleSize: number;
}

/** Tendance : régression linéaire simple sur le log-prix + position vs moyennes. */
export function trendAnalysis(candles: Candle[]): TrendAnalysis | null {
  if (candles.length < 20) return null;
  const closes = candles.map((c) => Math.log(Math.max(1e-12, c.close)));
  const n = closes.length;
  const xs = closes.map((_, i) => i);
  const mx = xs.reduce((a, b) => a + b, 0) / n;
  const my = closes.reduce((a, b) => a + b, 0) / n;
  let num = 0;
  let den = 0;
  for (let i = 0; i < n; i++) {
    num += (xs[i] - mx) * (closes[i] - my);
    den += (xs[i] - mx) ** 2;
  }
  const slope = den === 0 ? 0 : num / den;
  const slopePct = (Math.exp(slope * n) - 1) * 100;
  const price = candles[candles.length - 1].close;
  const closesRaw = candles.map((c) => c.close);
  const s50 = sma(closesRaw, Math.min(50, n)).at(-1) ?? null;
  const s200 = sma(closesRaw, Math.min(200, n)).at(-1) ?? null;
  const label: TrendLabel =
    slopePct > 25 ? 'strong_up' : slopePct > 6 ? 'up' : slopePct < -25 ? 'strong_down' : slopePct < -6 ? 'down' : 'sideways';
  return {
    label,
    slopePct,
    priceVsSma50: s50 ? ((price - s50) / s50) * 100 : null,
    priceVsSma200: s200 ? ((price - s200) / s200) * 100 : null,
    method:
      'Least-squares slope of log-price over the selected window, annualised to the window; plus price distance to simple moving averages.',
    sampleSize: n,
  };
}

/**
 * Détection de volumes anormaux : ratio volume courant / médiane des volumes
 * de la fenêtre. Seuil 3× => volume inhabituel.
 */
export function volumeAnomaly(candles: Candle[]): { ratio: number; median: number; latest: number } | null {
  if (candles.length < 10) return null;
  const vols = candles.slice(0, -1).map((c) => c.volume || 0);
  if (vols.length === 0) return null;
  const sorted = [...vols].sort((a, b) => a - b);
  const median = sorted[Math.floor(sorted.length / 2)];
  const latest = candles[candles.length - 1].volume || 0;
  if (median <= 0) return null;
  return { ratio: latest / median, median, latest };
}

export function confidenceFromScore(score: number): 'low' | 'medium' | 'high' {
  if (score >= 0.66) return 'high';
  if (score >= 0.33) return 'medium';
  return 'low';
}

export interface SignalDraftInput {
  assetId: string;
  assetName: string;
  assetSymbol: string;
  candles: Candle[];
  provenance: Provenance;
  nowMs?: number;
}

/**
 * Radar : construit des signaux à partir de mesures observées.
 * Aucun signal n'est émis si la base de comparaison est insuffisante.
 */
export function draftSignals(input: SignalDraftInput): RadarSignal[] {
  const { candles } = input;
  const out: RadarSignal[] = [];
  const now = input.nowMs ?? Date.now();
  const at = new Date(now).toISOString();
  if (candles.length >= 25) {
    const closes = candles.map((c) => c.close);
    const last = closes.at(-1)!;
    const dayAgo = closes.at(-25) ?? closes[0];
    const change = dayAgo > 0 ? ((last - dayAgo) / dayAgo) * 100 : 0;
    if (Math.abs(change) >= 5) {
      out.push({
        id: `sig-${input.assetId}-price-${Math.floor(now / 300000)}`,
        kind: change > 0 ? 'price_spike' : 'price_drop',
        assetId: input.assetId,
        assetName: input.assetName,
        assetSymbol: input.assetSymbol,
        observedValue: Number(change.toFixed(2)),
        comparisonValue: 0,
        metric: 'price_change_pct',
        window: '24h',
        at,
        confidence: confidenceFromScore(Math.min(1, Math.abs(change) / 15)),
        provenance: input.provenance,
      });
    }
  }
  const va = volumeAnomaly(candles);
  if (va && va.ratio >= 3) {
    out.push({
      id: `sig-${input.assetId}-volume-${Math.floor(now / 300000)}`,
      kind: 'volume_anomaly',
      assetId: input.assetId,
      assetName: input.assetName,
      assetSymbol: input.assetSymbol,
      observedValue: Number(va.latest.toFixed(2)),
      comparisonValue: Number(va.median.toFixed(2)),
      metric: 'volume_vs_median',
      window: 'window',
      at,
      confidence: confidenceFromScore(Math.min(1, (va.ratio - 3) / 6)),
      provenance: input.provenance,
    });
  }
  return out;
}
