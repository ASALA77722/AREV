/**
 * AREV — moteur de graphiques (TradingView Lightweight Charts).
 * · Bougies ou ligne, volumes, RSI, MACD, moyennes mobiles, Bollinger, VWAP.
 * · Thème synchronisé avec l'accent et le mode clair/sombre.
 * · Adapté au tactile (zoom/déplacement natifs) et au plein écran.
 */
import { useEffect, useRef, useState } from 'react';
import { usePrefs } from '../providers/app';
import {
  createChart,
  ColorType,
  CrosshairMode,
  LineStyle,
  type CandlestickData,
  type IChartApi,
  type IPriceLine,
  type ISeriesApi,
  type LineData,
  type Time,
  type UTCTimestamp,
} from 'lightweight-charts';
import type { Candle } from '@arev/shared';

export type ChartKind = 'candles' | 'line';

export interface IndicatorFlags {
  volume: boolean;
  rsi: boolean;
  macd: boolean;
  sma20: boolean;
  sma50: boolean;
  ema200: boolean;
  bollinger: boolean;
  vwap: boolean;
}

export const DEFAULT_INDICATORS: IndicatorFlags = {
  volume: true,
  rsi: false,
  macd: false,
  sma20: false,
  sma50: false,
  ema200: false,
  bollinger: false,
  vwap: false,
};

function sma(values: number[], period: number): (number | null)[] {
  const out: (number | null)[] = [];
  let sum = 0;
  for (let i = 0; i < values.length; i++) {
    sum += values[i];
    if (i >= period) sum -= values[i - period];
    out.push(i >= period - 1 ? sum / period : null);
  }
  return out;
}

function ema(values: number[], period: number): (number | null)[] {
  const k = 2 / (period + 1);
  const out: (number | null)[] = [];
  let prev: number | null = null;
  for (let i = 0; i < values.length; i++) {
    if (i < period - 1) {
      out.push(null);
      continue;
    }
    if (prev === null) {
      prev = values.slice(0, period).reduce((a, b) => a + b, 0) / period;
    } else {
      prev = values[i] * k + prev * (1 - k);
    }
    out.push(prev);
  }
  return out;
}

function rsiSeries(values: number[], period = 14): (number | null)[] {
  const out: (number | null)[] = new Array(values.length).fill(null);
  if (values.length <= period) return out;
  let gain = 0;
  let loss = 0;
  for (let i = 1; i <= period; i++) {
    const d = values[i] - values[i - 1];
    if (d >= 0) gain += d;
    else loss -= d;
  }
  let ag = gain / period;
  let al = loss / period;
  out[period] = al === 0 ? 100 : 100 - 100 / (1 + ag / al);
  for (let i = period + 1; i < values.length; i++) {
    const d = values[i] - values[i - 1];
    ag = (ag * (period - 1) + Math.max(0, d)) / period;
    al = (al * (period - 1) + Math.max(0, -d)) / period;
    out[i] = al === 0 ? 100 : 100 - 100 / (1 + ag / al);
  }
  return out;
}

function macdSeries(values: number[], fast = 12, slow = 26, signalPeriod = 9) {
  const ef = ema(values, fast);
  const es = ema(values, slow);
  const macdLine = values.map((_, i) => (ef[i] != null && es[i] != null ? (ef[i] as number) - (es[i] as number) : null));
  const validIdx = macdLine.findIndex((v) => v != null);
  const valid = macdLine.slice(validIdx).filter((v): v is number => v != null);
  const sigValid = ema(valid, signalPeriod);
  const signal = new Array(values.length).fill(null) as (number | null)[];
  for (let i = 0; i < sigValid.length; i++) signal[validIdx + i] = sigValid[i];
  const histogram = macdLine.map((v, i) => (v != null && signal[i] != null ? v - (signal[i] as number) : null));
  return { macdLine, signal, histogram };
}

function bollingerSeries(values: number[], period = 20, mult = 2) {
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

function vwapSeries(candles: Candle[]): (number | null)[] {
  let cumPV = 0;
  let cumV = 0;
  return candles.map((c) => {
    const typical = (c.high + c.low + c.close) / 3;
    cumPV += typical * c.volume;
    cumV += c.volume;
    return cumV > 0 ? cumPV / cumV : null;
  });
}

export interface ChartProps {
  candles: Candle[];
  kind?: ChartKind;
  indicators?: IndicatorFlags;
  height?: number;
  /** Affiche le curseur infobulle avec valeurs OHLC. */
  showLegend?: boolean;
  accent?: string;
  theme?: 'dark' | 'light';
  priceLines?: { price: number; color: string; title: string; dashed?: boolean }[];
}

export function Chart({
  candles,
  kind = 'candles',
  indicators = DEFAULT_INDICATORS,
  height = 380,
  showLegend = true,
  accent = '#20D69A',
  theme = 'dark',
  priceLines,
}: ChartProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const chartRef = useRef<IChartApi | null>(null);
  const mainSeriesRef = useRef<ISeriesApi<'Candlestick'> | ISeriesApi<'Line'> | null>(null);
  const extraSeriesRef = useRef<ISeriesApi<'Line' | 'Histogram'>[]>([]);
  const linesRef = useRef<IPriceLine[]>([]);
  const [legend, setLegend] = useState<{ o: number; h: number; l: number; c: number; v: number; t: number } | null>(null);
  const { t } = usePrefs();

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const dark = theme === 'dark';
    const grid = dark ? 'rgba(255,255,255,0.045)' : 'rgba(16,24,28,0.06)';
    const textColor = dark ? '#6F777B' : '#7C868C';
    const chart = createChart(el, {
      width: el.clientWidth,
      height,
      layout: {
        background: { type: ColorType.Solid, color: 'transparent' },
        textColor,
        fontFamily: "'SF Mono', ui-monospace, Menlo, monospace",
        // 11 px : lisible sans zoom sur iPhone, sans écraser le graphique.
        fontSize: 11,
      },
      grid: {
        vertLines: { color: grid },
        horzLines: { color: grid },
      },
      crosshair: {
        mode: CrosshairMode.Normal,
        vertLine: { color: dark ? 'rgba(255,255,255,0.24)' : 'rgba(16,24,28,0.28)', width: 1, style: LineStyle.Dashed, labelBackgroundColor: accent },
        horzLine: { color: dark ? 'rgba(255,255,255,0.24)' : 'rgba(16,24,28,0.28)', width: 1, style: LineStyle.Dashed, labelBackgroundColor: accent },
      },
      rightPriceScale: { borderColor: grid, scaleMargins: { top: 0.08, bottom: kind === 'candles' && indicators.volume ? 0.26 : 0.08 } },
      timeScale: { borderColor: grid, timeVisible: true, secondsVisible: false, rightOffset: 3, barSpacing: 8 },
      handleScale: { axisPressedMouseMove: true, mouseWheel: true, pinch: true },
      handleScroll: { mouseWheel: true, pressedMouseMove: true, horzTouchDrag: true, vertTouchDrag: false },
      localization: {
        locale: 'en-US',
        priceFormatter: (p: number) => (p >= 1000 ? p.toFixed(0) : p >= 1 ? p.toFixed(2) : p.toFixed(6)),
      },
    });
    chartRef.current = chart;

    const resize = () => {
      if (!containerRef.current) return;
      chart.applyOptions({ width: containerRef.current.clientWidth });
    };
    const ro = new ResizeObserver(resize);
    ro.observe(el);

    return () => {
      ro.disconnect();
      chart.remove();
      chartRef.current = null;
      mainSeriesRef.current = null;
      extraSeriesRef.current = [];
      linesRef.current = [];
    };
  }, [height, theme, accent, kind, indicators.volume]);

  // Données + indicateurs
  useEffect(() => {
    const chart = chartRef.current;
    if (!chart || !candles.length) return;
    // Réinitialise
    if (mainSeriesRef.current) {
      chart.removeSeries(mainSeriesRef.current);
      mainSeriesRef.current = null;
    }
    for (const s of extraSeriesRef.current) {
      try {
        chart.removeSeries(s);
      } catch {
        /* déjà retirée */
      }
    }
    extraSeriesRef.current = [];
    linesRef.current = [];

    const times = candles.map((c) => c.time as UTCTimestamp);
    const closes = candles.map((c) => c.close);

    if (kind === 'candles') {
      const series = chart.addCandlestickSeries({
        upColor: accent,
        downColor: '#FF4D5E',
        borderUpColor: accent,
        borderDownColor: '#FF4D5E',
        wickUpColor: accent,
        wickDownColor: '#FF4D5E',
        priceLineVisible: true,
        priceLineColor: accent,
        priceLineStyle: LineStyle.Dotted,
      });
      const data: CandlestickData[] = candles.map((c) => ({
        time: c.time as UTCTimestamp,
        open: c.open,
        high: c.high,
        low: c.low,
        close: c.close,
      }));
      series.setData(data);
      mainSeriesRef.current = series;
    } else {
      const series = chart.addLineSeries({
        color: accent,
        lineWidth: 2,
        priceLineVisible: true,
        priceLineStyle: LineStyle.Dotted,
        crosshairMarkerVisible: true,
      });
      const data: LineData[] = candles.map((c) => ({ time: c.time as UTCTimestamp, value: c.close }));
      series.setData(data);
      mainSeriesRef.current = series;
    }

    // Volume sur un panneau inférieur transparent
    if (indicators.volume) {
      const vol = chart.addHistogramSeries({
        priceFormat: { type: 'volume' },
        priceScaleId: 'vol',
        color: accent,
      });
      chart.priceScale('vol').applyOptions({ scaleMargins: { top: 0.82, bottom: 0 } });
      vol.setData(
        candles.map((c) => ({
          time: c.time as UTCTimestamp,
          value: c.volume,
          color: c.close >= c.open ? `${accent}55` : 'rgba(255,77,94,0.34)',
        })),
      );
      extraSeriesRef.current.push(vol);
    }

    const addLine = (values: (number | null)[], color: string, width: 1 | 2 = 1, dashed = false) => {
      const s = chart.addLineSeries({
        color,
        lineWidth: width,
        priceLineVisible: false,
        lastValueVisible: false,
        crosshairMarkerVisible: false,
        lineStyle: dashed ? LineStyle.Dashed : LineStyle.Solid,
      });
      s.setData(
        values
          .map((v, i) => ({ time: times[i], value: v }))
          .filter((d): d is { time: UTCTimestamp; value: number } => d.value != null),
      );
      extraSeriesRef.current.push(s);
    };

    if (indicators.sma20) addLine(sma(closes, 20), '#6AA6FF');
    if (indicators.sma50) addLine(sma(closes, 50), '#F5B544');
    if (indicators.ema200) addLine(ema(closes, 200), '#8B7BFF');
    if (indicators.bollinger) {
      const b = bollingerSeries(closes);
      addLine(b.upper, '#8B7BFF', 1, true);
      addLine(b.middle, 'rgba(139,123,255,0.5)', 1);
      addLine(b.lower, '#8B7BFF', 1, true);
    }
    if (indicators.vwap) addLine(vwapSeries(candles), '#5EE6B4', 1, true);

    // RSI & MACD dans des panneaux séparés (échelle propre par série)
    if (indicators.rsi) {
      const r = chart.addLineSeries({ color: '#F5B544', lineWidth: 2, priceScaleId: 'rsi', priceLineVisible: false, lastValueVisible: false });
      chart.priceScale('rsi').applyOptions({ scaleMargins: { top: 0.66, bottom: 0.02 }, visible: false });
      r.setData(
        rsiSeries(closes)
          .map((v, i) => ({ time: times[i], value: v }))
          .filter((d): d is { time: UTCTimestamp; value: number } => d.value != null),
      );
      for (const level of [70, 30]) {
        linesRef.current.push(
          r.createPriceLine({ price: level, color: 'rgba(245,181,68,0.35)', lineWidth: 1, lineStyle: LineStyle.Dashed, axisLabelVisible: false, title: '' }),
        );
      }
      extraSeriesRef.current.push(r);
    }
    if (indicators.macd) {
      const m = macdSeries(closes);
      const hist = chart.addHistogramSeries({ priceScaleId: 'macd', priceLineVisible: false, lastValueVisible: false });
      chart.priceScale('macd').applyOptions({ scaleMargins: { top: 0.72, bottom: 0.01 }, visible: false });
      hist.setData(
        m.histogram
          .map((v, i) => ({ time: times[i], value: v, color: (v ?? 0) >= 0 ? `${accent}66` : 'rgba(255,77,94,0.4)' }))
          .filter((d): d is { time: UTCTimestamp; value: number; color: string } => d.value != null),
      );
      extraSeriesRef.current.push(hist);
      const macdLine = chart.addLineSeries({ priceScaleId: 'macd', color: '#6AA6FF', lineWidth: 1, priceLineVisible: false, lastValueVisible: false });
      macdLine.setData(
        m.macdLine
          .map((v, i) => ({ time: times[i], value: v }))
          .filter((d): d is { time: UTCTimestamp; value: number } => d.value != null),
      );
      extraSeriesRef.current.push(macdLine);
      const sigLine = chart.addLineSeries({ priceScaleId: 'macd', color: '#FF7A8A', lineWidth: 1, priceLineVisible: false, lastValueVisible: false });
      sigLine.setData(
        m.signal
          .map((v, i) => ({ time: times[i], value: v }))
          .filter((d): d is { time: UTCTimestamp; value: number } => d.value != null),
      );
      extraSeriesRef.current.push(sigLine);
    }

    if (priceLines && mainSeriesRef.current) {
      for (const pl of priceLines) {
        linesRef.current.push(
          mainSeriesRef.current.createPriceLine({
            price: pl.price,
            color: pl.color,
            lineWidth: 1,
            lineStyle: pl.dashed === false ? LineStyle.Solid : LineStyle.Dashed,
            axisLabelVisible: true,
            title: pl.title,
          }),
        );
      }
    }

    chart.timeScale().fitContent();

    const handler = (param: Parameters<Parameters<IChartApi['subscribeCrosshairMove']>[0]>[0]) => {
      if (!param.time || !mainSeriesRef.current) {
        setLegend(null);
        return;
      }
      const data = param.seriesData.get(mainSeriesRef.current) as CandlestickData | LineData | undefined;
      if (!data) {
        setLegend(null);
        return;
      }
      const candle = candles.find((c) => c.time === param.time);
      if (!candle) return;
      setLegend({ o: candle.open, h: candle.high, l: candle.low, c: candle.close, v: candle.volume, t: candle.time });
    };
    chart.subscribeCrosshairMove(handler);
    return () => {
      chart.unsubscribeCrosshairMove(handler);
    };
  }, [candles, kind, indicators, accent, priceLines]);

  const fmt = (n: number) => (n >= 1000 ? n.toFixed(2) : n >= 1 ? n.toFixed(4) : n.toFixed(8));

  return (
    <div style={{ position: 'relative' }}>
      {showLegend ? (
        <div
          className="mono"
          style={{
            position: 'absolute',
            top: 6,
            left: 8,
            zIndex: 3,
            fontSize: 11.5,
            display: 'flex',
            gap: 10,
            pointerEvents: 'none',
            color: 'var(--text-faint)',
            background: 'color-mix(in srgb, var(--bg) 70%, transparent)',
            padding: '2px 7px',
            borderRadius: 5,
            flexWrap: 'wrap',
            maxWidth: 'calc(100% - 16px)',
          }}
          aria-live="off"
        >
          {legend ? (
            <>
              <span>O {fmt(legend.o)}</span>
              <span>H {fmt(legend.h)}</span>
              <span>L {fmt(legend.l)}</span>
              <span style={{ color: legend.c >= legend.o ? 'var(--emerald)' : 'var(--danger)' }}>C {fmt(legend.c)}</span>
              <span className="hide-sm">V {legend.v >= 1e6 ? `${(legend.v / 1e6).toFixed(2)}M` : legend.v.toFixed(0)}</span>
            </>
          ) : (
            <span style={{ opacity: 0.55 }}>{t('chart.hoverHint')}</span>
          )}
        </div>
      ) : null}
      <div ref={containerRef} className="chart-host" style={{ width: '100%', height }} />
    </div>
  );
}
