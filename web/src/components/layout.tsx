/**
 * AREV — primitives de mise en page.
 *
 * L'ancienne interface empilait des « cartes » partout : chaque information
 * devenait un bloc bordé, ce qui donnait un mur de boîtes. Ces primitives
 * inversent la logique : on structure par sections, titres, tableaux et
 * séparateurs fins ; le contour n'est utilisé que pour un élément qui doit
 * réellement se distinguer (état actif, contenu interactif isolé).
 */
import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';

/**
 * Section de page : un titre, une action facultative, puis du contenu posé à
 * même la surface. Pas de bordure, uniquement un filet supérieur discret.
 */
export function Section({
  title,
  subtitle,
  action,
  children,
  className = '',
  divider = true,
}: {
  title?: ReactNode;
  subtitle?: ReactNode;
  action?: ReactNode;
  children: ReactNode;
  className?: string;
  divider?: boolean;
}) {
  return (
    <section className={`pv-section${divider ? ' pv-section--divided' : ''} ${className}`}>
      {title || action ? (
        <header className="pv-section__head">
          <div className="pv-section__titles">
            {title ? <h2 className="pv-section__title">{title}</h2> : null}
            {subtitle ? <p className="pv-section__sub">{subtitle}</p> : null}
          </div>
          {action ? <div className="pv-section__action">{action}</div> : null}
        </header>
      ) : null}
      {children}
    </section>
  );
}

/** Lien « voir tout » uniforme en fin d'en-tête de section. */
export function SectionLink({ to, children }: { to: string; children: ReactNode }) {
  return (
    <Link to={to} className="pv-link">
      {children}
      <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" aria-hidden>
        <path d="M9 6l6 6-6 6" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    </Link>
  );
}

/**
 * Panneau : surface légèrement plus claire, sans bordure, pour un contenu
 * interactif qui a besoin d'être délimité (graphique, formulaire).
 */
export function Panel({
  title,
  action,
  children,
  className = '',
  flush = false,
}: {
  title?: ReactNode;
  action?: ReactNode;
  children: ReactNode;
  className?: string;
  flush?: boolean;
}) {
  return (
    <div className={`pv-panel ${className}`}>
      {title || action ? (
        <div className="pv-panel__head">
          {title ? <h3 className="pv-panel__title">{title}</h3> : null}
          {action ? <div className="pv-panel__action">{action}</div> : null}
        </div>
      ) : null}
      <div className={flush ? 'pv-panel__body pv-panel__body--flush' : 'pv-panel__body'}>{children}</div>
    </div>
  );
}

/** Statistique isolée : libellé discret, valeur forte. */
export function Metric({
  label,
  value,
  delta,
  hint,
  size = 'md',
}: {
  label: ReactNode;
  value: ReactNode;
  delta?: ReactNode;
  hint?: ReactNode;
  size?: 'sm' | 'md' | 'lg';
}) {
  return (
    <div className={`pv-metric pv-metric--${size}`}>
      <span className="pv-metric__label">{label}</span>
      <span className="pv-metric__value">{value}</span>
      {delta ? <span className="pv-metric__delta">{delta}</span> : null}
      {hint ? <span className="pv-metric__hint">{hint}</span> : null}
    </div>
  );
}

/** Bandeau de statistiques alignées horizontalement, séparées par des filets. */
export function MetricRow({ children, className = '' }: { children: ReactNode; className?: string }) {
  return <div className={`pv-metrics ${className}`}>{children}</div>;
}

/**
 * Tableau de données professionnel : en-têtes alignés, colonnes numériques en
 * chiffres tabulaires, lignes cliquables, tri par colonne.
 */
export function DataTable({ children, className = '' }: { children: ReactNode; className?: string }) {
  return (
    <div className={`pv-table-wrap ${className}`}>
      <table className="pv-table">{children}</table>
    </div>
  );
}

export function Th({
  children,
  align = 'end',
  sort,
  onSort,
  className = '',
}: {
  children: ReactNode;
  align?: 'start' | 'end' | 'center';
  sort?: 'asc' | 'desc' | false;
  onSort?: () => void;
  className?: string;
}) {
  const sortable = Boolean(onSort);
  return (
    <th
      scope="col"
      className={`pv-th pv-th--${align}${sortable ? ' is-sortable' : ''} ${className}`}
      aria-sort={sortable ? (sort === 'asc' ? 'ascending' : sort === 'desc' ? 'descending' : 'none') : undefined}
      onClick={onSort}
      onKeyDown={
        sortable
          ? (e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                onSort!();
              }
            }
          : undefined
      }
      tabIndex={sortable ? 0 : undefined}
    >
      {children}
      {sortable ? (
        <span className={`pv-th__sort${sort ? ' is-active' : ''}`} aria-hidden>
          {sort === 'asc' ? '▲' : sort === 'desc' ? '▼' : '↕'}
        </span>
      ) : null}
    </th>
  );
}

export function Td({
  children,
  align = 'end',
  className = '',
  colSpan,
}: {
  children: ReactNode;
  align?: 'start' | 'end' | 'center';
  className?: string;
  colSpan?: number;
}) {
  return (
    <td className={`pv-td pv-td--${align} ${className}`} colSpan={colSpan}>
      {children}
    </td>
  );
}

/** Onglets de section, style soulignement (et non pastilles). */
export function Tabs({
  items,
  value,
  onChange,
  ariaLabel,
}: {
  items: { id: string; label: ReactNode; count?: number }[];
  value: string;
  onChange: (id: string) => void;
  ariaLabel: string;
}) {
  return (
    <div className="pv-tabs" role="tablist" aria-label={ariaLabel}>
      {items.map((item) => (
        <button
          key={item.id}
          role="tab"
          type="button"
          aria-selected={value === item.id}
          className={`pv-tab${value === item.id ? ' is-active' : ''}`}
          onClick={() => onChange(item.id)}
        >
          {item.label}
          {item.count != null ? <span className="pv-tab__count">{item.count}</span> : null}
        </button>
      ))}
    </div>
  );
}

/** Segments de période (24H, 7J…) pour les graphiques. */
export function Periods<T extends string>({
  items,
  value,
  onChange,
  ariaLabel,
}: {
  items: { id: T; label: string }[];
  value: T;
  onChange: (id: T) => void;
  ariaLabel: string;
}) {
  return (
    <div className="pv-periods" role="group" aria-label={ariaLabel}>
      {items.map((item) => (
        <button
          key={item.id}
          type="button"
          className={`pv-period${value === item.id ? ' is-active' : ''}`}
          aria-pressed={value === item.id}
          onClick={() => onChange(item.id)}
        >
          {item.label}
        </button>
      ))}
    </div>
  );
}
