/**
 * AREV — état global : préférences, session, notifications, favoris.
 * Les préférences d'affichage (langue, devise, thème, accent, animations) sont
 * stockées localement et, si l'utilisateur est connecté, synchronisées serveur.
 */
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { Check, Info, X, XCircle } from 'lucide-react';
import {
  DICTIONARIES,
  LOCALE_META,
  translate,
  type Locale,
  type MessageKey,
  type PublicUser,
} from '@arev/shared';
import { api, ApiError, setCsrfToken, type Envelope } from '../lib/api';

// ── Notifications ─────────────────────────────────────────────────────────
export type ToastKind = 'success' | 'error' | 'info';
export interface Toast {
  id: number;
  kind: ToastKind;
  title: string;
  message?: string;
}

interface ToastContextValue {
  toasts: Toast[];
  push: (t: Omit<Toast, 'id'>) => void;
  dismiss: (id: number) => void;
}

const ToastContext = createContext<ToastContextValue | null>(null);

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([]);
  const counter = useRef(0);

  const dismiss = useCallback((id: number) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const push = useCallback(
    (t: Omit<Toast, 'id'>) => {
      const id = ++counter.current;
      setToasts((prev) => [...prev.slice(-3), { ...t, id }]);
      setTimeout(() => dismiss(id), 5200);
    },
    [dismiss],
  );

  const value = useMemo(() => ({ toasts, push, dismiss }), [toasts, push, dismiss]);
  return <ToastContext.Provider value={value}>{children}</ToastContext.Provider>;
}

/**
 * Rendu des notifications. Sans ce composant, `push()` alimentait un état que
 * rien n'affichait : les erreurs API et les confirmations restaient invisibles.
 */
export function ToastViewport() {
  const { toasts, dismiss } = useToast();
  const { t } = usePrefs();
  if (toasts.length === 0) return null;
  return (
    <div className="toasts" role="region" aria-label={t('common.dismiss')}>
      {toasts.map((toast) => (
        <div
          key={toast.id}
          className={`toast toast--${toast.kind}`}
          role={toast.kind === 'error' ? 'alert' : 'status'}
          aria-live={toast.kind === 'error' ? 'assertive' : 'polite'}
        >
          <span className="toast__icon" aria-hidden>
            {toast.kind === 'error' ? <XCircle size={15} /> : toast.kind === 'success' ? <Check size={15} /> : <Info size={15} />}
          </span>
          <div className="toast__body">
            <div className="toast__title">{toast.title}</div>
            {toast.message ? <div className="toast__msg">{toast.message}</div> : null}
          </div>
          <button
            type="button"
            className="btn btn--ghost btn--sm btn--icon"
            aria-label={t('common.dismiss')}
            onClick={() => dismiss(toast.id)}
          >
            <X size={13} />
          </button>
        </div>
      ))}
    </div>
  );
}

export function useToast(): ToastContextValue {
  const ctx = useContext(ToastContext);
  if (!ctx) throw new Error('useToast must be used inside ToastProvider');
  return ctx;
}

/** Affiche une erreur API de façon homogène. */
export function useApiError() {
  const { push } = useToast();
  return useCallback(
    (err: unknown, title?: string) => {
      const message =
        err instanceof ApiError
          ? err.status === 0
            ? err.message
            : err.message
          : err instanceof Error
            ? err.message
            : 'Unexpected error';
      push({ kind: 'error', title: title ?? 'Action failed', message });
    },
    [push],
  );
}

// ── Préférences ───────────────────────────────────────────────────────────
export type Theme = 'dark' | 'light';

export interface Preferences {
  locale: Locale;
  theme: Theme;
  accent: string;
  currency: string;
  reduceMotion: boolean;
}

const PREF_KEY = 'arev:prefs:v1';

export const ACCENT_PRESETS: { name: string; value: string }[] = [
  { name: 'Emerald', value: '#20D69A' },
  { name: 'Aurora', value: '#5ee6b4' },
  { name: 'Azur', value: '#3E9BFF' },
  { name: 'Iris', value: '#8B7BFF' },
  { name: 'Amber', value: '#F5B544' },
  { name: 'Rosé', value: '#FF7A8A' },
  { name: 'Ararat', value: '#D4AF37' },
];

function defaultPrefs(): Preferences {
  const nav = typeof navigator !== 'undefined' ? navigator.language.slice(0, 2) : 'fr';
  // La langue du navigateur est respectée si elle est prise en charge ; sinon
  // l'application retombe sur le français, sa langue de référence.
  const locale = (Object.keys(DICTIONARIES) as Locale[]).includes(nav as Locale) ? (nav as Locale) : 'fr';
  const prefersReduced =
    typeof window !== 'undefined' && window.matchMedia
      ? window.matchMedia('(prefers-reduced-motion: reduce)').matches
      : false;
  return {
    locale,
    theme: 'dark',
    accent: '#20D69A',
    currency: LOCALE_META[locale].currency,
    reduceMotion: prefersReduced,
  };
}

function loadPrefs(): Preferences {
  try {
    const raw = localStorage.getItem(PREF_KEY);
    if (!raw) return defaultPrefs();
    const parsed = JSON.parse(raw) as Partial<Preferences>;
    return { ...defaultPrefs(), ...parsed };
  } catch {
    return defaultPrefs();
  }
}

interface PrefsContextValue {
  prefs: Preferences;
  setPrefs: (patch: Partial<Preferences>) => void;
  t: (key: MessageKey, vars?: Record<string, string | number>) => string;
  dir: 'ltr' | 'rtl';
  dateLocale: string;
}

const PrefsContext = createContext<PrefsContextValue | null>(null);

function hexToRgb(hex: string): string {
  const clean = hex.replace('#', '');
  const full = clean.length === 3 ? clean.split('').map((c) => c + c).join('') : clean;
  const n = Number.parseInt(full, 16);
  if (!Number.isFinite(n)) return '32 214 154';
  return `${(n >> 16) & 255} ${(n >> 8) & 255} ${n & 255}`;
}

export function PrefsProvider({ children }: { children: ReactNode }) {
  const [prefs, setPrefsState] = useState<Preferences>(() => loadPrefs());

  const setPrefs = useCallback((patch: Partial<Preferences>) => {
    setPrefsState((prev) => {
      const next = { ...prev, ...patch };
      // La devise suit la langue sauf choix explicite postérieur.
      try {
        localStorage.setItem(PREF_KEY, JSON.stringify(next));
      } catch {
        /* quota ou mode privé : les préférences restent en mémoire */
      }
      return next;
    });
  }, []);

  useEffect(() => {
    const root = document.documentElement;
    root.dataset.theme = prefs.theme;
    root.dataset.motion = prefs.reduceMotion ? 'reduced' : 'full';
    root.style.setProperty('--accent-rgb', hexToRgb(prefs.accent));
    root.style.setProperty('--accent', prefs.accent);
    root.lang = prefs.locale;
    root.dir = LOCALE_META[prefs.locale].dir;
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', prefs.theme === 'dark' ? '#080A0B' : '#F4F6F7');
  }, [prefs]);

  const t = useCallback(
    (key: MessageKey, vars?: Record<string, string | number>) => translate(prefs.locale, key, vars),
    [prefs.locale],
  );

  const value = useMemo(
    () => ({
      prefs,
      setPrefs,
      t,
      dir: LOCALE_META[prefs.locale].dir,
      dateLocale: LOCALE_META[prefs.locale].dateLocale,
    }),
    [prefs, setPrefs, t],
  );

  return <PrefsContext.Provider value={value}>{children}</PrefsContext.Provider>;
}

export function usePrefs(): PrefsContextValue {
  const ctx = useContext(PrefsContext);
  if (!ctx) throw new Error('usePrefs must be used inside PrefsProvider');
  return ctx;
}

// ── Session ───────────────────────────────────────────────────────────────
interface AuthContextValue {
  user: PublicUser | null;
  loading: boolean;
  signIn: (email: string, password: string) => Promise<void>;
  signUp: (email: string, password: string, displayName: string) => Promise<void>;
  signOut: () => Promise<void>;
  refresh: () => Promise<void>;
  updateUser: (patch: Partial<PublicUser>) => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<PublicUser | null>(null);
  const [loading, setLoading] = useState(true);

  const refresh = useCallback(async () => {
    try {
      const res = await api.get<Envelope<{ user: PublicUser; csrfToken: string } | null>>('/api/auth/me', {
        allowUnauthorized: true,
      });
      if (res.data) {
        setCsrfToken(res.data.csrfToken);
        setUser(res.data.user);
      } else {
        setCsrfToken(null);
        setUser(null);
      }
    } catch {
      setUser(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const signIn = useCallback(
    async (email: string, password: string) => {
      const res = await api.post<Envelope<{ user: PublicUser; csrfToken: string }>>('/api/auth/login', { email, password });
      setCsrfToken(res.data.csrfToken);
      setUser(res.data.user);
    },
    [],
  );

  const signUp = useCallback(async (email: string, password: string, displayName: string) => {
    const res = await api.post<Envelope<{ user: PublicUser; csrfToken: string }>>('/api/auth/register', {
      email,
      password,
      displayName,
    });
    setCsrfToken(res.data.csrfToken);
    setUser(res.data.user);
  }, []);

  const signOut = useCallback(async () => {
    try {
      await api.post('/api/auth/logout');
    } catch {
      /* déconnexion optimiste même si l'appel échoue */
    }
    setCsrfToken(null);
    setUser(null);
  }, []);

  const updateUser = useCallback((patch: Partial<PublicUser>) => {
    setUser((prev) => (prev ? { ...prev, ...patch } : prev));
  }, []);

  const value = useMemo(
    () => ({ user, loading, signIn, signUp, signOut, refresh, updateUser }),
    [user, loading, signIn, signUp, signOut, refresh, updateUser],
  );
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}

// ── Favoris ───────────────────────────────────────────────────────────────
interface WatchlistContextValue {
  ids: Set<string>;
  toggle: (assetId: string) => Promise<void>;
  has: (assetId: string) => boolean;
  count: number;
}

const WatchlistContext = createContext<WatchlistContextValue | null>(null);

export function WatchlistProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const [ids, setIds] = useState<Set<string>>(new Set());
  const { push } = useToast();
  const { t } = usePrefs();

  useEffect(() => {
    let cancelled = false;
    if (!user) {
      setIds(new Set());
      return;
    }
    void (async () => {
      try {
        const res = await api.get<Envelope<{ assetId: string }[]>>('/api/watchlist');
        if (!cancelled) setIds(new Set(res.data.map((e) => e.assetId)));
      } catch {
        /* silence : les favoris ne sont pas critiques */
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [user]);

  const toggle = useCallback(
    async (assetId: string) => {
      if (!user) {
        push({ kind: 'info', title: 'Sign in required', message: 'Create a free account to keep a watchlist.' });
        throw new ApiError(401, 'unauthorized', 'Sign in required');
      }
      const has = ids.has(assetId);
      // Mise à jour optimiste, annulée en cas d'échec.
      setIds((prev) => {
        const next = new Set(prev);
        if (has) next.delete(assetId);
        else next.add(assetId);
        return next;
      });
      try {
        if (has) await api.del(`/api/watchlist/${encodeURIComponent(assetId)}`);
        else await api.post('/api/watchlist', { assetId });
        push({
          kind: 'success',
          title: has ? t('markets.removeFavorite') : t('markets.addFavorite'),
          message: assetId,
        });
      } catch (err) {
        setIds((prev) => {
          const next = new Set(prev);
          if (has) next.add(assetId);
          else next.delete(assetId);
          return next;
        });
        push({ kind: 'error', title: t('common.error'), message: (err as Error).message });
      }
    },
    [ids, push, t, user],
  );

  const has = useCallback((assetId: string) => ids.has(assetId), [ids]);
  const value = useMemo(() => ({ ids, toggle, has, count: ids.size }), [ids, toggle, has]);
  return <WatchlistContext.Provider value={value}>{children}</WatchlistContext.Provider>;
}

export function useWatchlist(): WatchlistContextValue {
  const ctx = useContext(WatchlistContext);
  if (!ctx) throw new Error('useWatchlist must be used inside WatchlistProvider');
  return ctx;
}

export function AppProviders({ children }: { children: ReactNode }) {
  return (
    <ToastProvider>
      <PrefsProvider>
        <AuthProvider>
          <WatchlistProvider>{children}</WatchlistProvider>
        </AuthProvider>
      </PrefsProvider>
    </ToastProvider>
  );
}
