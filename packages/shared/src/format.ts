/**
 * Formatage localisé (monnaies, pourcentages, dates).
 * Le formatage est centralisé pour garantir des formats cohérents partout.
 */

export interface FormatOptions {
  locale?: string;
  currency?: string;
  compact?: boolean;
}

const FALLBACK_LOCALE = 'en-US';

function safeLocale(locale?: string): string {
  if (!locale) return FALLBACK_LOCALE;
  try {
    // Vérifie que la locale est supportée par le moteur.
    new Intl.NumberFormat(locale);
    return locale;
  } catch {
    return FALLBACK_LOCALE;
  }
}

/** Nombre de décimales pertinent selon l'ordre de grandeur du prix. */
export function priceDecimals(value: number): number {
  const abs = Math.abs(value);
  if (abs === 0) return 2;
  if (abs >= 1000) return 2;
  if (abs >= 1) return 2;
  if (abs >= 0.1) return 4;
  if (abs >= 0.01) return 4;
  if (abs >= 0.0001) return 6;
  return 8;
}

export function formatCurrency(
  value: number | null | undefined,
  opts: FormatOptions = {},
): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return '—';
  const locale = safeLocale(opts.locale);
  const currency = opts.currency ?? 'USD';
  const abs = Math.abs(value);
  if (opts.compact || abs >= 1_000_000) {
    return new Intl.NumberFormat(locale, {
      style: 'currency',
      currency,
      notation: abs >= 1_000_000 ? 'compact' : 'standard',
      maximumFractionDigits: abs >= 1_000_000 ? 2 : priceDecimals(value),
    }).format(value);
  }
  return new Intl.NumberFormat(locale, {
    style: 'currency',
    currency,
    minimumFractionDigits: Math.min(2, priceDecimals(value)),
    maximumFractionDigits: priceDecimals(value),
  }).format(value);
}

export function formatCompactNumber(value: number | null | undefined, locale?: string): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return '—';
  return new Intl.NumberFormat(safeLocale(locale), {
    notation: 'compact',
    maximumFractionDigits: 2,
  }).format(value);
}

export function formatNumber(value: number | null | undefined, locale?: string, digits = 0): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return '—';
  return new Intl.NumberFormat(safeLocale(locale), { maximumFractionDigits: digits }).format(value);
}

export function formatPercent(value: number | null | undefined, locale?: string, digits = 2): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return '—';
  const sign = value > 0 ? '+' : '';
  return `${sign}${new Intl.NumberFormat(safeLocale(locale), {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  }).format(value)}%`;
}

export function formatDate(iso: string | number | Date | null | undefined, locale?: string): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return new Intl.DateTimeFormat(safeLocale(locale), {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(d);
}

export function formatDateTime(iso: string | number | Date | null | undefined, locale?: string): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return new Intl.DateTimeFormat(safeLocale(locale), {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    timeZone: 'UTC',
    timeZoneName: 'short',
  }).format(d);
}

export function formatTime(iso: string | number | Date | null | undefined, locale?: string): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return new Intl.DateTimeFormat(safeLocale(locale), {
    hour: '2-digit',
    minute: '2-digit',
    timeZone: 'UTC',
  }).format(d);
}

/** « il y a 3 min », traduit par Intl.RelativeTimeFormat. */
export function formatRelative(iso: string | null | undefined, locale?: string, now = Date.now()): string {
  if (!iso) return '—';
  const t = new Date(iso).getTime();
  if (Number.isNaN(t)) return '—';
  const diff = Math.round((t - now) / 1000);
  const rtf = new Intl.RelativeTimeFormat(safeLocale(locale), { numeric: 'auto' });
  const units: [Intl.RelativeTimeFormatUnit, number][] = [
    ['year', 31536000],
    ['month', 2592000],
    ['week', 604800],
    ['day', 86400],
    ['hour', 3600],
    ['minute', 60],
    ['second', 1],
  ];
  for (const [unit, sec] of units) {
    if (Math.abs(diff) >= sec || unit === 'second') {
      return rtf.format(Math.round(diff / sec), unit);
    }
  }
  return rtf.format(diff, 'second');
}

export function formatAddress(address: string, head = 6, tail = 4): string {
  if (!address) return '—';
  if (address.length <= head + tail + 3) return address;
  return `${address.slice(0, head)}…${address.slice(-tail)}`;
}

export function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}
