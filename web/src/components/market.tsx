/**
 * AREV — composants de marché.
 * · AssetLogo : initiales déterministes quand aucun logo sous licence n'est
 *   disponible (on n'affiche jamais un faux logo).
 * · Sparkline : mini-courbe SVG animée issue d'une série réelle ou démo.
 * · PriceCell : valeur + variation, avec animation de changement.
 */
import { useMemo, type ReactNode } from 'react';
import { Star } from 'lucide-react';
import {
  formatCompactNumber,
  formatCurrency,
  formatPercent,
  type AssetWithQuote,
  type Candle,
} from '@arev/shared';
import { usePrefs, useWatchlist } from '../providers/app';
import { usePriceFlash } from '../lib/hooks';

const LOGO_GRADIENTS = [
  ['#20D69A', '#0E7A58'],
  ['#3E9BFF', '#1B4E8F'],
  ['#8B7BFF', '#3F3585'],
  ['#F5B544', '#8A5F12'],
  ['#FF7A8A', '#8E2A38'],
  ['#5EE6B4', '#1C7355'],
  ['#6AA6FF', '#274C7D'],
  ['#D4AF37', '#6B5518'],
];

function hashOf(text: string): number {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h);
}

export function AssetLogo({
  asset,
  size = 'md',
  src,
}: {
  asset: { symbol: string; name: string; image?: string | null };
  size?: 'sm' | 'md' | 'lg';
  src?: string | null;
}) {
  const image = src ?? asset.image ?? null;
  const initials = asset.symbol.slice(0, 3).toUpperCase();
  const [c1, c2] = LOGO_GRADIENTS[hashOf(asset.symbol) % LOGO_GRADIENTS.length];
  const cls = `asset-logo ${size === 'lg' ? 'asset-logo--lg' : size === 'sm' ? 'asset-logo--sm' : ''}`;
  if (image) {
    return (
      <span className={cls} aria-hidden>
        <img src={image} alt="" loading="lazy" decoding="async" />
      </span>
    );
  }
  return (
    <span
      className={cls}
      aria-hidden
      style={{
        background: `linear-gradient(145deg, ${c1}33, ${c2}22)`,
        borderColor: `${c1}44`,
        color: c1,
        fontWeight: 700,
      }}
    >
      {initials.length > 3 ? initials.slice(0, 2) : initials}
    </span>
  );
}

export function Sparkline({
  candles,
  positive,
  width = 108,
  height = 30,
  strokeWidth = 1.4,
}: {
  candles: Candle[] | number[] | undefined;
  positive?: boolean;
  width?: number;
  height?: number;
  strokeWidth?: number;
}) {
  const values = useMemo(() => {
    if (!candles || candles.length === 0) return [];
    if (typeof candles[0] === 'number') {
      const arr = candles as number[];
      // Sous-échantillonne pour rester léger.
      const step = Math.max(1, Math.floor(arr.length / 40));
      return arr.filter((_, i) => i % step === 0);
    }
    const arr = (candles as Candle[]).map((c) => c.close);
    const step = Math.max(1, Math.floor(arr.length / 40));
    return arr.filter((_, i) => i % step === 0);
  }, [candles]);

  if (values.length < 2) {
    return <div style={{ width, height }} aria-hidden />;
  }
  const min = Math.min(...values);
  const max = Math.max(...values);
  const range = max - min || 1;
  const up = positive ?? values[values.length - 1] >= values[0];
  const color = up ? 'var(--emerald)' : 'var(--danger)';
  const points = values
    .map((v, i) => {
      const x = (i / (values.length - 1)) * width;
      const y = height - ((v - min) / range) * (height - 4) - 2;
      return `${x.toFixed(2)},${y.toFixed(2)}`;
    })
    .join(' ');
  const areaId = `spark-${Math.round(min * 1e6) % 99999}-${values.length}`;
  return (
    <svg width={width} height={height} viewBox={`0 0 ${width} ${height}`} aria-hidden focusable="false">
      <defs>
        <linearGradient id={areaId} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={color} stopOpacity="0.28" />
          <stop offset="100%" stopColor={color} stopOpacity="0" />
        </linearGradient>
      </defs>
      <polygon points={`0,${height} ${points} ${width},${height}`} fill={`url(#${areaId})`} />
      <polyline
        points={points}
        fill="none"
        stroke={color}
        strokeWidth={strokeWidth}
        strokeLinecap="round"
        strokeLinejoin="round"
        style={{ ['--dash' as string]: '400' }}
      />
    </svg>
  );
}

export function ChangeText({
  value,
  digits = 2,
  arrow,
}: {
  value: number | null | undefined;
  digits?: number;
  arrow?: boolean;
}) {
  const { prefs, dateLocale } = usePrefs();
  if (value === null || value === undefined || !Number.isFinite(value)) {
    return <span className="faint">—</span>;
  }
  const cls = value > 0 ? 'up' : value < 0 ? 'down' : 'flat';
  return (
    <span className={`num ${cls}`}>
      {arrow ? (value > 0 ? '▲ ' : value < 0 ? '▼ ' : '') : ''}
      {formatPercent(value, dateLocale, digits)}
    </span>
  );
}

export function PriceCell({
  value,
  currency,
  digits,
  flash,
}: {
  value: number | null | undefined;
  currency?: string;
  digits?: number;
  flash?: boolean;
}) {
  const { prefs, dateLocale } = usePrefs();
  const direction = usePriceFlash(flash ? value : undefined);
  if (value === null || value === undefined) return <span className="faint">—</span>;
  const text =
    digits != null
      ? new Intl.NumberFormat(dateLocale, {
          style: 'currency',
          currency: currency ?? prefs.currency,
          minimumFractionDigits: digits,
          maximumFractionDigits: digits,
        }).format(value)
      : formatCurrency(value, { locale: dateLocale, currency: currency ?? prefs.currency });
  return (
    <span className={`num ${direction ? (direction === 'up' ? 'flash-up' : 'flash-down') : ''}`} style={{ padding: '0 3px', borderRadius: 4 }}>
      {text}
    </span>
  );
}

export function MarketCapCell({ value }: { value: number | null | undefined }) {
  const { dateLocale } = usePrefs();
  if (value == null) return <span className="faint">—</span>;
  return <span className="num">{formatCurrency(value, { locale: dateLocale, compact: true })}</span>;
}

export function VolumeCell({ value }: { value: number | null | undefined }) {
  const { dateLocale } = usePrefs();
  if (value == null) return <span className="faint">—</span>;
  return <span className="num">{formatCompactNumber(value, dateLocale)}</span>;
}

export function FavoriteButton({ assetId, symbol }: { assetId: string; symbol: string }) {
  const { has, toggle } = useWatchlist();
  const { t } = usePrefs();
  const active = has(assetId);
  return (
    <button
      className="icon-btn"
      style={{ width: 28, height: 28 }}
      aria-pressed={active}
      aria-label={`${active ? t('markets.removeFavorite') : t('markets.addFavorite')} ${symbol}`}
      title={active ? t('markets.removeFavorite') : t('markets.addFavorite')}
      onClick={(e) => {
        e.stopPropagation();
        e.preventDefault();
        void toggle(assetId);
      }}
    >
      <Star
        size={15}
        fill={active ? 'var(--accent)' : 'none'}
        stroke={active ? 'var(--accent)' : 'currentColor'}
        style={{ transition: 'transform 220ms cubic-bezier(.22,1,.36,1)', transform: active ? 'scale(1.12)' : 'none' }}
      />
    </button>
  );
}

export function AssetRow({
  asset,
  onClick,
  children,
}: {
  asset: AssetWithQuote;
  onClick?: () => void;
  children: ReactNode;
}) {
  return (
    <tr className={onClick ? 'is-clickable' : ''} onClick={onClick} tabIndex={onClick ? 0 : undefined}
      onKeyDown={(e) => {
        if (onClick && (e.key === 'Enter' || e.key === ' ')) {
          e.preventDefault();
          onClick();
        }
      }}
      role={onClick ? 'link' : undefined}
    >
      {children}
    </tr>
  );
}
