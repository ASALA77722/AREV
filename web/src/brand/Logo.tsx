/**
 * AREV — identité de marque.
 * Le symbole est un soleil arménien stylisé : un disque central, huit rayons
 * géométriques et un anneau ouvert. Construction entièrement originale,
 * aucune référence à un symbole Bitcoin.
 */
import type { SVGProps } from 'react';

export interface SunMarkProps extends Omit<SVGProps<SVGSVGElement>, 'viewBox'> {
  size?: number;
  /** Affiche l'anneau extérieur. */
  ring?: boolean;
  title?: string;
}

export function SunMark({ size = 32, ring = true, title, ...rest }: SunMarkProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 48 48"
      fill="none"
      role={title ? 'img' : 'presentation'}
      aria-hidden={title ? undefined : true}
      aria-label={title}
      {...rest}
    >
      {title ? <title>{title}</title> : null}
      {/* Anneau extérieur ouvert : identité */}
      {ring ? (
        <circle
          cx="24"
          cy="24"
          r="21"
          stroke="currentColor"
          strokeOpacity="0.28"
          strokeWidth="1.2"
          strokeDasharray="76 56"
          strokeLinecap="round"
          transform="rotate(-28 24 24)"
        />
      ) : null}
      {/* Huit rayons géométriques */}
      <g stroke="currentColor" strokeWidth="1.9" strokeLinecap="round">
        <path d="M24 4.6v5.6" />
        <path d="M24 37.8v5.6" />
        <path d="M4.6 24h5.6" />
        <path d="M37.8 24h5.6" />
        <path d="M10.5 10.5l3.9 3.9" strokeOpacity="0.62" />
        <path d="M33.6 33.6l3.9 3.9" strokeOpacity="0.62" />
        <path d="M37.5 10.5l-3.9 3.9" strokeOpacity="0.62" />
        <path d="M14.4 33.6l-3.9 3.9" strokeOpacity="0.62" />
      </g>
      {/* Disque central plein + croissant de lumière */}
      <circle cx="24" cy="24" r="8.4" fill="currentColor" fillOpacity="0.15" />
      <circle cx="24" cy="24" r="8.4" stroke="currentColor" strokeWidth="1.7" />
      <path
        d="M24 17.1a6.9 6.9 0 0 1 0 13.8 8.4 8.4 0 0 0 0-13.8Z"
        fill="currentColor"
        fillOpacity="0.9"
      />
      <circle cx="24" cy="24" r="2.1" fill="currentColor" />
    </svg>
  );
}

/** Logo complet horizontal (symbole + mot-symbole + signature). */
export function Wordmark({ compact = false }: { compact?: boolean }) {
  return (
    <span style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
      <SunMark size={34} />
      {!compact ? (
        <span className="brand-text">
          <strong>AREV</strong>
          <span>Արև · Digital Finance</span>
        </span>
      ) : null}
    </span>
  );
}

/** Version monochrome pour favicon / icône d'application. */
export function IconMark({ color = '#20D69A' }: { color?: string }) {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" width="512" height="512" viewBox="0 0 512 512">
      <defs>
        <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#111416" />
          <stop offset="1" stopColor="#080A0B" />
        </linearGradient>
      </defs>
      <rect width="512" height="512" rx="112" fill="url(#bg)" />
      <g transform="translate(146 146) scale(4.6)" color={color}>
        <circle cx="24" cy="24" r="21" stroke={color} strokeOpacity="0.28" strokeWidth="1.2" strokeDasharray="76 56" strokeLinecap="round" transform="rotate(-28 24 24)" fill="none" />
        <g stroke={color} strokeWidth="1.9" strokeLinecap="round">
          <path d="M24 4.6v5.6" />
          <path d="M24 37.8v5.6" />
          <path d="M4.6 24h5.6" />
          <path d="M37.8 24h5.6" />
          <path d="M10.5 10.5l3.9 3.9" strokeOpacity="0.62" />
          <path d="M33.6 33.6l3.9 3.9" strokeOpacity="0.62" />
          <path d="M37.5 10.5l-3.9 3.9" strokeOpacity="0.62" />
          <path d="M14.4 33.6l-3.9 3.9" strokeOpacity="0.62" />
        </g>
        <circle cx="24" cy="24" r="8.4" fill={color} fillOpacity="0.15" />
        <circle cx="24" cy="24" r="8.4" stroke={color} strokeWidth="1.7" fill="none" />
        <path d="M24 17.1a6.9 6.9 0 0 1 0 13.8 8.4 8.4 0 0 0 0-13.8Z" fill={color} fillOpacity="0.9" />
        <circle cx="24" cy="24" r="2.1" fill={color} />
      </g>
    </svg>
  );
}
