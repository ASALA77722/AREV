/**
 * Substitut de `lightweight-charts` pour les tests de rendu.
 *
 * jsdom ne fournit ni canvas ni mesure de texte : le vrai moteur de rendu lève
 * « Value is null » dans son calcul de largeur d'axe. Le comportement de
 * l'application (provenance, libellés, interactions) est testé avec ce double,
 * tandis que les indicateurs (RSI, MACD, VWAP…) sont testés séparément sur les
 * fonctions pures de `server/src/services/analytics.ts`.
 */
import { vi } from 'vitest';

function makeSeries() {
  return {
    setData: vi.fn(),
    applyOptions: vi.fn(),
    priceScale: () => ({ applyOptions: vi.fn() }),
    setMarkers: vi.fn(),
    createPriceLine: vi.fn(() => ({})),
    removePriceLine: vi.fn(),
  };
}

export function createChart() {
  const series: ReturnType<typeof makeSeries>[] = [];
  const timeScaleHandlers: (() => void)[] = [];
  return {
    addCandlestickSeries: () => {
      const s = makeSeries();
      series.push(s);
      return s;
    },
    addLineSeries: () => {
      const s = makeSeries();
      series.push(s);
      return s;
    },
    addHistogramSeries: () => {
      const s = makeSeries();
      series.push(s);
      return s;
    },
    addAreaSeries: () => {
      const s = makeSeries();
      series.push(s);
      return s;
    },
    removeSeries: vi.fn(),
    priceScale: () => ({ applyOptions: vi.fn() }),
    timeScale: () => ({
      fitContent: vi.fn(),
      applyOptions: vi.fn(),
      setVisibleLogicalRange: vi.fn(),
      getVisibleLogicalRange: () => ({ from: 0, to: 10 }),
    }),
    subscribeCrosshairMove: vi.fn(),
    unsubscribeCrosshairMove: vi.fn(),
    applyOptions: vi.fn(),
    resize: vi.fn(),
    remove: vi.fn(() => {
      timeScaleHandlers.length = 0;
    }),
  };
}

export const ColorType = { Solid: 'solid' } as const;
export const CrosshairMode = { Normal: 0, Magnet: 1 } as const;
export const LineStyle = { Solid: 0, Dotted: 1, Dashed: 2 } as const;
export type UTCTimestamp = number;
export type CandlestickData = { time: number; open: number; high: number; low: number; close: number };
export type LineData = { time: number; value: number };
export type HistogramData = { time: number; value: number; color?: string };
