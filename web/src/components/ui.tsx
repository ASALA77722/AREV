/**
 * AREV — primitives d'interface réutilisables.
 * Chaque élément interactif est réellement fonctionnel et accessible au
 * clavier. Aucun bouton décoratif.
 */
import {
  cloneElement,
  forwardRef,
  isValidElement,
  useEffect,
  useId,
  useRef,
  useState,
  type ButtonHTMLAttributes,
  type InputHTMLAttributes,
  type ReactElement,
  type ReactNode,
  type SelectHTMLAttributes,
  type TextareaHTMLAttributes,
} from 'react';
import { AlertTriangle, Check, ChevronDown, Info, X, XCircle } from 'lucide-react';
import { formatRelative, type Provenance } from '@arev/shared';
import { usePrefs } from '../providers/app';

type Variant = 'primary' | 'secondary' | 'ghost' | 'outline' | 'danger';
type Size = 'sm' | 'md' | 'lg';

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: Variant;
  size?: Size;
  block?: boolean;
  icon?: ReactNode;
  iconRight?: ReactNode;
  loading?: boolean;
}

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  { variant = 'secondary', size = 'md', block, icon, iconRight, loading, children, className, disabled, ...rest },
  ref,
) {
  const classes = [
    'btn',
    `btn--${variant}`,
    size !== 'md' ? `btn--${size}` : '',
    block ? 'btn--block' : '',
    !children ? 'btn--icon' : '',
    className ?? '',
  ]
    .filter(Boolean)
    .join(' ');
  return (
    <button
      ref={ref}
      className={classes}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      onPointerMove={(e) => {
        // Positionne l'effet lumineux sous le curseur.
        const rect = e.currentTarget.getBoundingClientRect();
        e.currentTarget.style.setProperty('--mx', `${e.clientX - rect.left}px`);
        e.currentTarget.style.setProperty('--my', `${e.clientY - rect.top}px`);
      }}
      {...rest}
    >
      {loading ? <span className="spinner" aria-hidden /> : icon}
      {children}
      {iconRight}
    </button>
  );
});

export function IconButton({
  label,
  children,
  active,
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & { label: string; active?: boolean }) {
  return (
    <button className="icon-btn" aria-label={label} title={label} aria-pressed={active} {...rest}>
      {children}
    </button>
  );
}

export function Card({
  children,
  className = '',
  interactive,
  as = 'div',
  ...rest
}: {
  children: ReactNode;
  className?: string;
  interactive?: boolean;
  as?: 'div' | 'section' | 'article';
} & React.HTMLAttributes<HTMLDivElement>) {
  const Tag = as;
  return (
    <Tag className={`card ${interactive ? 'card--interactive' : ''} ${className}`} {...rest}>
      {children}
    </Tag>
  );
}

export function CardHead({
  title,
  icon,
  action,
  sub,
}: {
  title: ReactNode;
  icon?: ReactNode;
  action?: ReactNode;
  sub?: ReactNode;
}) {
  return (
    <div className="card__head">
      {icon ? <span className="card__title-icon">{icon}</span> : null}
      <div style={{ minWidth: 0 }}>
        <h3>{title}</h3>
        {sub ? <div className="card__sub">{sub}</div> : null}
      </div>
      <span className="spacer" />
      {action}
    </div>
  );
}

export function Field({
  label,
  hint,
  error,
  children,
  htmlFor,
}: {
  label: string;
  hint?: string;
  error?: string | null;
  children: ReactNode;
  htmlFor?: string;
}) {
  const generatedId = useId();
  const controlId = htmlFor ?? generatedId;
  // Nom accessible garanti : le libellé est associé au contrôle via `for` quand
  // c'est un élément natif, sinon via `aria-label` (jamais de champ orphelin).
  const labelled = isValidElement(children)
    ? cloneElement(children as ReactElement<{ id?: string; 'aria-label'?: string }>, {
        id: (children.props as { id?: string }).id ?? controlId,
        'aria-label': (children.props as { 'aria-label'?: string })['aria-label'] ?? label,
      })
    : children;
  return (
    <div className="field">
      <label className="field__label" htmlFor={controlId}>
        {label}
      </label>
      {labelled}
      {error ? (
        <span className="field__error" role="alert">
          <AlertTriangle size={12} /> {error}
        </span>
      ) : hint ? (
        <span className="field__hint">{hint}</span>
      ) : null}
    </div>
  );
}

export const Input = forwardRef<HTMLInputElement, InputHTMLAttributes<HTMLInputElement> & { invalid?: boolean }>(
  function Input({ invalid, className = '', ...rest }, ref) {
    return <input ref={ref} className={`input ${className}`} aria-invalid={invalid || undefined} {...rest} />;
  },
);

export const Select = forwardRef<HTMLSelectElement, SelectHTMLAttributes<HTMLSelectElement>>(function Select(
  { className = '', children, ...rest },
  ref,
) {
  return (
    <select ref={ref} className={`select ${className}`} {...rest}>
      {children}
    </select>
  );
});

export const Textarea = forwardRef<HTMLTextAreaElement, TextareaHTMLAttributes<HTMLTextAreaElement>>(
  function Textarea({ className = '', ...rest }, ref) {
    return <textarea ref={ref} className={`textarea ${className}`} {...rest} />;
  },
);

export function Switch({
  checked,
  onChange,
  label,
}: {
  checked: boolean;
  onChange: (v: boolean) => void;
  label: string;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      className="switch"
      onClick={() => onChange(!checked)}
    />
  );
}

export function Badge({
  children,
  tone = 'neutral',
  title,
}: {
  children: ReactNode;
  tone?: 'neutral' | 'accent' | 'up' | 'down' | 'warn' | 'demo';
  title?: string;
}) {
  return (
    <span className={`badge badge--${tone}`} title={title}>
      {children}
    </span>
  );
}

export function Tabs<T extends string>({
  tabs,
  value,
  onChange,
  ariaLabel,
}: {
  tabs: { id: T; label: string; count?: number }[];
  value: T;
  onChange: (id: T) => void;
  ariaLabel: string;
}) {
  return (
    <div className="tabs" role="tablist" aria-label={ariaLabel}>
      {tabs.map((tab) => (
        <button
          key={tab.id}
          role="tab"
          id={`tab-${tab.id}`}
          aria-selected={value === tab.id}
          aria-controls={`panel-${tab.id}`}
          className={`tab-btn ${value === tab.id ? 'is-active' : ''}`}
          onClick={() => onChange(tab.id)}
        >
          {tab.label}
          {tab.count != null ? <span className="faint" style={{ marginLeft: 6 }}>{tab.count}</span> : null}
        </button>
      ))}
    </div>
  );
}

export function Segmented<T extends string>({
  options,
  value,
  onChange,
  label,
}: {
  /**
   * `role="radio"` (par défaut) : le conteneur devient une `radiogroup`.
   * `toggle` : le conteneur est un simple groupe et chaque bouton porte
   * `aria-pressed` — utile quand la commande bascule un état durable.
   */
  options: { id: T; label: string; mode?: 'radio' | 'toggle' }[];
  value: T;
  onChange: (id: T) => void;
  label: string;
}) {
  const toggleMode = options.length > 0 && options.every((o) => o.mode === 'toggle');
  return (
    <div className="segmented" role={toggleMode ? 'group' : 'radiogroup'} aria-label={label}>
      {options.map((o) => (
        <button
          key={o.id}
          type="button"
          role={toggleMode ? undefined : 'radio'}
          aria-checked={toggleMode ? undefined : value === o.id}
          aria-pressed={toggleMode ? value === o.id : undefined}
          onClick={() => onChange(o.id)}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function EmptyState({
  icon,
  title,
  description,
  action,
}: {
  icon?: ReactNode;
  title: string;
  description?: ReactNode;
  action?: ReactNode;
}) {
  return (
    <div className="empty">
      {icon}
      <h4>{title}</h4>
      {description ? <p>{description}</p> : null}
      {action}
    </div>
  );
}

export function Skeleton({ height = 14, width = '100%', radius = 6 }: { height?: number; width?: number | string; radius?: number }) {
  return <div className="skeleton" style={{ height, width, borderRadius: radius }} aria-hidden />;
}

export function ErrorState({ message, onRetry }: { message: string; onRetry?: () => void }) {
  const { t } = usePrefs();
  return (
    <div className="alert alert--danger" role="alert">
      <XCircle size={15} />
      <div style={{ flex: 1 }}>
        <div>{message}</div>
        {onRetry ? (
          <button className="btn btn--sm btn--danger" style={{ marginTop: 8 }} onClick={onRetry}>
            {t('common.retry')}
          </button>
        ) : null}
      </div>
    </div>
  );
}

export function Alert({
  tone = 'info',
  title,
  children,
}: {
  tone?: 'info' | 'warn' | 'danger' | 'success';
  title?: string;
  children: ReactNode;
}) {
  const Icon = tone === 'danger' ? XCircle : tone === 'warn' ? AlertTriangle : tone === 'success' ? Check : Info;
  return (
    <div className={`alert alert--${tone}`} role={tone === 'danger' ? 'alert' : undefined}>
      <Icon size={15} />
      <div>
        {title ? <strong style={{ display: 'block', marginBottom: 2 }}>{title}</strong> : null}
        {children}
      </div>
    </div>
  );
}

/** Badge de provenance : source + fraîcheur + statut. Jamais masqué. */
export function ProvenanceTag({
  provenance,
  demo,
  compact,
}: {
  provenance?: Provenance | null;
  demo?: boolean;
  compact?: boolean;
}) {
  const { t, dateLocale } = usePrefs();
  if (!provenance && !demo) return null;
  const isDemo = demo ?? provenance?.synthetic === true;
  const status = provenance?.status;
  const label =
    status === 'live'
      ? t('common.live')
      : status === 'cached'
        ? t('common.cached')
        : status === 'stale'
          ? t('common.stale')
          : status === 'synthetic'
            ? t('common.synthetic')
            : t('common.unavailable');
  const dotClass =
    status === 'live' ? 'dot--live' : status === 'cached' ? 'dot--live' : status === 'stale' ? 'dot--stale' : 'dot--off';
  if (isDemo) {
    return (
      <span className="provenance" title={t('common.synthetic')}>
        <Badge tone="demo">DEMO</Badge>
        {!compact ? <span>{t('common.synthetic')}</span> : null}
      </span>
    );
  }
  return (
    <span className="provenance" title={`${provenance?.source ?? ''} · ${provenance?.fetchedAt ?? ''}`}>
      <span className={`dot ${dotClass}`} />
      <span>{label}</span>
      {!compact && provenance?.source ? (
        <>
          <span className="provenance__sep">·</span>
          <span>{provenance.source}</span>
        </>
      ) : null}
      {provenance?.fetchedAt ? (
        <>
          <span className="provenance__sep">·</span>
          <span>{formatRelative(provenance.fetchedAt, dateLocale)}</span>
        </>
      ) : null}
    </span>
  );
}

export function Modal({
  open,
  onClose,
  title,
  children,
  footer,
  labelledBy,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  children: ReactNode;
  footer?: ReactNode;
  labelledBy?: string;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const titleId = useId();
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
      if (e.key === 'Tab' && ref.current) {
        const focusables = ref.current.querySelectorAll<HTMLElement>(
          'button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])',
        );
        if (focusables.length === 0) return;
        const first = focusables[0];
        const last = focusables[focusables.length - 1];
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    };
    document.addEventListener('keydown', onKey);
    const previouslyFocused = document.activeElement as HTMLElement | null;
    const timer = setTimeout(() => {
      ref.current?.querySelector<HTMLElement>('input, button, textarea, select')?.focus();
    }, 40);
    return () => {
      document.removeEventListener('keydown', onKey);
      clearTimeout(timer);
      previouslyFocused?.focus?.();
    };
  }, [open, onClose]);

  if (!open) return null;
  const { t } = usePrefs();
  return (
    <div className="modal-backdrop" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div
        className="modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby={labelledBy ?? titleId}
        ref={ref}
      >
        <div className="modal__head">
          <h3 id={titleId}>{title}</h3>
          <span className="spacer" />
          <IconButton label={t('common.close')} onClick={onClose}>
            <X size={16} />
          </IconButton>
        </div>
        {children}
        {footer ? <div className="modal__actions">{footer}</div> : null}
      </div>
    </div>
  );
}

export function Chip({
  children,
  active,
  onClick,
  onRemove,
}: {
  children: ReactNode;
  active?: boolean;
  onClick?: () => void;
  onRemove?: () => void;
}) {
  const { t } = usePrefs();
  return (
    <button type="button" className={`chip ${active ? 'is-active' : ''}`} aria-pressed={active} onClick={onClick}>
      {children}
      {onRemove ? (
        <span
          className="chip__x"
          role="button"
          tabIndex={-1}
          aria-label={t('common.remove')}
          onClick={(e) => {
            e.stopPropagation();
            onRemove();
          }}
        >
          <X size={11} />
        </span>
      ) : null}
    </button>
  );
}

export function Disclosure({ summary, children }: { summary: ReactNode; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  return (
    <div>
      <button
        className="btn btn--ghost btn--sm"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
        style={{ paddingLeft: 0 }}
      >
        <ChevronDown
          size={14}
          style={{ transform: open ? 'rotate(180deg)' : 'none', transition: 'transform 200ms' }}
        />
        {summary}
      </button>
      {open ? <div className="anim-fade" style={{ marginTop: 6 }}>{children}</div> : null}
    </div>
  );
}
