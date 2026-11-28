/**
 * Tests des indicateurs techniques et des détections d'anomalies.
 * Les formules sont vérifiées sur des séries contrôlées, puis les propriétés
 * attendues (bornes, alignement, monotonie) sur des données synthétiques.
 */
import { describe, expect, it } from 'vitest';
import {
  annualizedVolatility,
  bollinger,
  correlation,
  confidenceFromScore,
  ema,
  macd,
  rsi,
  sma,
  stdev,
  trendAnalysis,
  volumeAnomaly,
  vwap,
} from '../src/services/analytics.js';
import type { Candle } from '@arev/shared';

function candle(time: number, close: number, volume = 100): Candle {
  return { time, open: close, high: close * 1.01, low: close * 0.99, close, volume };
}

const ascending = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];

describe('moyennes', () => {
  it('SMA de période 3 sur une série croissante', () => {
    expect(sma(ascending, 3)).toEqual([null, null, 2, 3, 4, 5, 6, 7, 8, 9]);
  });

  it('SMA refuse une période invalide', () => {
    expect(() => sma(ascending, 0)).toThrow();
  });

  it('EMA converge vers la valeur constante', () => {
    const out = ema(Array(30).fill(5), 10).filter((v): v is number => v != null);
    expect(out.length).toBeGreaterThan(0);
    for (const v of out) expect(v).toBeCloseTo(5, 6);
  });

  it('EMA est plus réactive qu’une SMA sur un saut de prix', () => {
    const series = [...Array(20).fill(10), 20, 20, 20];
    const e = ema(series, 5).pop() as number;
    const s = sma(series, 5).pop() as number;
    expect(e).toBeGreaterThan(s);
  });
});

describe('RSI', () => {
  it('vaut 100 sur une série strictement croissante', () => {
    const values = Array.from({ length: 20 }, (_, i) => 100 + i);
    const out = rsi(values, 14).filter((v): v is number => v != null);
    expect(out.at(-1)).toBeCloseTo(100, 5);
  });

  it('reste borné entre 0 et 100', () => {
    const values = Array.from({ length: 120 }, (_, i) => 100 + Math.sin(i / 3) * 10);
    for (const v of rsi(values, 14)) {
      if (v == null) continue;
      expect(v).toBeGreaterThanOrEqual(0);
      expect(v).toBeLessThanOrEqual(100);
    }
  });

  it('renvoie null quand l’historique est insuffisant', () => {
    expect(rsi([1, 2, 3], 14).every((v) => v == null)).toBe(true);
  });
});

describe('MACD', () => {
  it('produit trois séries alignées sur l’entrée', () => {
    const values = Array.from({ length: 60 }, (_, i) => 100 + i);
    const result = macd(values, 12, 26, 9);
    expect(result.macd).toHaveLength(values.length);
    expect(result.signal).toHaveLength(values.length);
    expect(result.histogram).toHaveLength(values.length);
    expect(result.macd.at(-1)).toBeGreaterThan(0);
  });
});

describe('Bollinger', () => {
  it('encadre la SMA et s’élargit avec la volatilité', () => {
    const calm = Array(40).fill(100);
    const b = bollinger(calm, 20, 2);
    const last = b.upper.at(-1) as number;
    expect(last).toBeCloseTo(100, 6);
    const wild = Array.from({ length: 40 }, (_, i) => (i % 2 ? 130 : 70));
    const bw = bollinger(wild, 20, 2);
    expect((bw.upper.at(-1) as number) - (bw.lower.at(-1) as number)).toBeGreaterThan(50);
  });
});

describe('VWAP', () => {
  it('reste dans l’intervalle de prix de la séance', () => {
    const candles = [candle(1, 100, 10), candle(2, 110, 10), candle(3, 90, 10)];
    const out = vwap(candles).filter((v): v is number => v != null);
    for (const v of out) {
      expect(v).toBeGreaterThanOrEqual(90);
      expect(v).toBeLessThanOrEqual(110);
    }
  });
});

describe('volatilité et corrélation', () => {
  it('écart-type nul pour une série constante', () => {
    expect(stdev([4, 4, 4, 4])).toBe(0);
  });

  it('volatilité annualisée positive sur des bougies réelles', () => {
    const candles = Array.from({ length: 60 }, (_, i) => candle(i * 86400, 100 + Math.sin(i / 4) * 6));
    const vol = annualizedVolatility(candles);
    expect(vol).not.toBeNull();
    expect(vol as number).toBeGreaterThan(0);
  });

  it('corrélation égale à 1 pour deux séries identiques', () => {
    const a = [1, 2, 3, 4, 5, 6, 7, 8];
    expect(correlation(a, a)).toBeCloseTo(1, 6);
  });

  it('corrélation opposée proche de -1', () => {
    const a = [1, 2, 3, 4, 5, 6, 7, 8];
    const b = a.map((v) => -v);
    expect(correlation(a, b)).toBeCloseTo(-1, 6);
  });

  it('corrélation indéfinie si une série est plate', () => {
    expect(correlation([1, 1, 1, 1], [1, 2, 3, 4])).toBeNull();
  });
});

describe('tendance et anomalies', () => {
  const up = Array.from({ length: 80 }, (_, i) => candle(i * 3600, 100 + i * 2));
  const flat = Array.from({ length: 80 }, (_, i) => candle(i * 3600, 100 + Math.sin(i)));

  it('détecte une tendance haussière', () => {
    const t = trendAnalysis(up);
    expect(t).not.toBeNull();
    expect(['up', 'strong_up']).toContain(t!.label);
  });

  it('détecte un marché sans direction', () => {
    const t = trendAnalysis(flat);
    expect(t!.label).toBe('sideways');
  });

  it('refuse d’analyser un historique trop court', () => {
    expect(trendAnalysis(up.slice(0, 5))).toBeNull();
  });

  it('mesure un pic de volume par rapport à la médiane', () => {
    const candles = Array.from({ length: 30 }, (_, i) => candle(i, 100, i === 29 ? 1000 : 100));
    const anomaly = volumeAnomaly(candles);
    expect(anomaly).not.toBeNull();
    expect(anomaly!.ratio).toBeGreaterThan(5);
  });

  it('les niveaux de confiance sont ordonnés', () => {
    // Le score est normalisé entre 0 et 1.
    expect(confidenceFromScore(0.1)).toBe('low');
    expect(confidenceFromScore(0.5)).toBe('medium');
    expect(confidenceFromScore(0.9)).toBe('high');
  });
});
