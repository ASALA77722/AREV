/**
 * AREV — coquille applicative.
 * Desktop : navigation latérale repliable, persistée.
 * Mobile  : barre inférieure à 5 rubriques + tiroir « Menu ».
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import {
  Bell,
  ChevronsLeft,
  ChevronsRight,
  Search,
  Moon,
  Sun,
  LogIn,
  ShieldAlert,
  X,
  User,
} from 'lucide-react';
import { formatRelative } from '@arev/shared';
import { ALL_NAV_ITEMS, MOBILE_PRIMARY, NAV_GROUPS } from '../lib/nav';
import { useAuth, usePrefs, useToast } from '../providers/app';
import { useMediaQuery } from '../lib/hooks';
import { SunMark } from '../brand/Logo';
import { CommandSearch } from './CommandSearch';
import { Badge, Button, IconButton, ProvenanceTag } from './ui';
import { useQuery } from '../lib/hooks';
import { api, type Envelope } from '../lib/api';
import type { ProviderHealth } from '@arev/shared';

const COLLAPSE_KEY = 'arev:nav:collapsed';

export function ScrollToTop() {
  const { pathname } = useLocation();
  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
  }, [pathname]);
  return null;
}

export function Shell() {
  const { prefs, setPrefs, t, dateLocale } = usePrefs();
  const { user, signOut } = useAuth();
  const [collapsed, setCollapsed] = useState(() => localStorage.getItem(COLLAPSE_KEY) === '1');
  const [menuOpen, setMenuOpen] = useState(false);
  const drawerRef = useRef<HTMLDivElement>(null);

  // Tiroir mobile : fermeture au clavier (Échap), focus initial et piégeage du
  // focus à l'intérieur du panneau, comme pour les modales.
  useEffect(() => {
    if (!menuOpen) return;
    const panel = drawerRef.current;
    const focusables = () =>
      Array.from(
        panel?.querySelectorAll<HTMLElement>('a[href], button:not([disabled]), input, select, textarea, [tabindex]:not([tabindex="-1"])') ?? [],
      );
    focusables()[0]?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        setMenuOpen(false);
        return;
      }
      if (e.key !== 'Tab') return;
      const items = focusables();
      if (items.length === 0) return;
      const first = items[0];
      const last = items[items.length - 1];
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
    };
    document.addEventListener('keydown', onKey);
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = previousOverflow;
    };
  }, [menuOpen]);
  const [searchOpen, setSearchOpen] = useState(false);
  const isMobile = useMediaQuery('(max-width: 1100px)');
  const location = useLocation();
  const navigate = useNavigate();
  const { push } = useToast();

  const toggleCollapse = useCallback(() => {
    setCollapsed((v) => {
      localStorage.setItem(COLLAPSE_KEY, v ? '0' : '1');
      return !v;
    });
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setSearchOpen(true);
      }
      if (e.key === 'Escape') setMenuOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  useEffect(() => {
    setMenuOpen(false);
  }, [location.pathname]);

  // État des fournisseurs (bandeau honnête si un service est en panne).
  const providers = useQuery<ProviderHealth[]>(
    'providers',
    () => api.get<Envelope<ProviderHealth[]>>('/api/providers'),
    { pollMs: 180_000, staleMs: 60_000 },
  );
  const downProviders = useMemo(
    () => (providers.data ?? []).filter((p) => !p.reachable && p.id !== 'demo'),
    [providers.data],
  );

  const groups = NAV_GROUPS.map((g) => ({
    ...g,
    items: g.items.filter((i) => (!i.adminOnly || user?.role === 'admin') && (!i.auth || Boolean(user) || i.to !== '/profile')),
  })).filter((g) => g.items.length > 0);

  const isMenuRoute = MOBILE_PRIMARY.some((m) => m.to !== '__menu' && (m.to === '/' ? location.pathname === '/' : location.pathname.startsWith(m.to)));

  return (
    <div className="app" data-collapsed={collapsed && !isMobile}>
      <a className="skip-link" href="#main">
        {t('shell.skip')}
      </a>
      {!isMobile ? (
        <aside className="sidebar" aria-label={t('shell.mainNav')}>
          <Link to="/" className="sidebar__brand" aria-label="AREV home">
            <span className="brand-mark" style={{ color: 'var(--accent)' }}>
              <SunMark size={22} ring={false} />
            </span>
            <span className="brand-text">
              <strong>AREV</strong>
              <span>Արև · Digital Finance</span>
            </span>
          </Link>
          <nav className="sidebar__nav">
            {groups.map((group) => (
              <div className="nav-group" key={group.id}>
                <div className="nav-group__label">{t(group.labelKey)}</div>
                {group.items.map((item) => (
                  <NavLink
                    key={item.to}
                    to={item.to}
                    end={item.end}
                    className={({ isActive }) => `nav-item ${isActive ? 'is-active' : ''}`}
                    data-label={t(item.labelKey)}
                    title={collapsed ? t(item.labelKey) : undefined}
                  >
                    <item.icon size={17} strokeWidth={1.8} />
                    <span className="nav-item__label">{t(item.labelKey)}</span>
                  </NavLink>
                ))}
              </div>
            ))}
          </nav>
          <div className="sidebar__footer">
            <div style={{ padding: '0 12px 6px' }}>
              <ProvenanceTag provenance={providers.data?.[0] ? undefined : null} demo={downProviders.length > 0} compact />
            </div>
            <button className="collapse-btn" onClick={toggleCollapse} aria-label={collapsed ? t('nav.expand') : t('nav.collapse')}>
              {collapsed ? <ChevronsRight size={15} /> : <ChevronsLeft size={15} />}
              <span>{t('nav.collapse')}</span>
            </button>
          </div>
        </aside>
      ) : null}

      <div className="main">
        <header className={`topbar${isMobile ? ' topbar--branded' : ''}`}>
          {isMobile ? (
            <Link to="/" className="brand-lockup" aria-label="AREV home">
              <span className="brand-lockup__mark">
                <SunMark size={22} ring={false} />
              </span>
              <span className="brand-lockup__name">AREV</span>
            </Link>
          ) : null}
          <div className="searchbox hide-on-mobile" onClick={() => setSearchOpen(true)}>
            <Search size={15} />
            <input
              placeholder={t('common.search') + '…'}
              aria-label={t('common.search')}
              readOnly
              onFocus={() => setSearchOpen(true)}
              style={{ cursor: 'pointer' }}
            />
            <kbd>⌘K</kbd>
          </div>
          <span className="topbar__crumb">{t(ALL_NAV_ITEMS.find((i) => i.to !== '/' && location.pathname.startsWith(i.to))?.labelKey ?? 'nav.home')}</span>
          <span className="spacer" />
          <div className="topbar__actions">
            <IconButton
              label={prefs.theme === 'dark' ? t('settings.light') : t('settings.dark')}
              onClick={() => setPrefs({ theme: prefs.theme === 'dark' ? 'light' : 'dark' })}
              className="hide-on-mobile"
            >
              {prefs.theme === 'dark' ? <Sun size={17} /> : <Moon size={17} />}
            </IconButton>
            <IconButton label={t('nav.radar')} onClick={() => navigate('/radar')}>
              <Bell size={17} />
              {downProviders.length > 0 ? <span className="icon-btn__dot" aria-hidden /> : null}
            </IconButton>
            {user ? (
              <Link to="/profile" className="icon-btn" aria-label={t('nav.profile')} title={user.displayName}>
                <User size={17} />
              </Link>
            ) : (
              <Button size="sm" variant="primary" icon={<LogIn size={14} />} onClick={() => navigate('/auth')}>
                <span className="hide-sm">{t('common.signIn')}</span>
              </Button>
            )}
          </div>
        </header>

        <main className="content" id="main" key={location.pathname}>
          {downProviders.length > 0 ? (
            <div className="mode-banner mode-banner--slim" role="status">
              <span className="dot dot--off" aria-hidden />
              <span className="mode-banner__text">
                {t('common.synthetic')}
                <Link to="/status" className="mode-banner__link">
                  {t('common.learnMore')}
                </Link>
              </span>
              <button onClick={() => navigate('/status')} aria-label={t('common.learnMore')}>
                <X size={12} />
              </button>
            </div>
          ) : null}
          <Outlet />
          <SiteFooter />
        </main>
      </div>

      {isMobile ? (
        <nav className="tabbar" aria-label={t('shell.primaryNav')}>
          <div className="tabbar__inner">
            {MOBILE_PRIMARY.map((item) => {
              if (item.to === '__menu') {
                return (
                  <button
                    key="menu"
                    className={`tab ${menuOpen || (!isMenuRoute && location.pathname !== '/') ? 'is-active' : ''}`}
                    onClick={() => setMenuOpen((v) => !v)}
                    aria-expanded={menuOpen}
                    aria-label={t('nav.menu')}
                  >
                    <item.icon size={19} strokeWidth={1.9} />
                    {t('nav.menu')}
                  </button>
                );
              }
              const active = item.to === '/' ? location.pathname === '/' : location.pathname.startsWith(item.to);
              return (
                <NavLink key={item.to} to={item.to} className={`tab ${active ? 'is-active' : ''}`}>
                  <item.icon size={19} strokeWidth={1.9} />
                  {t(item.labelKey)}
                </NavLink>
              );
            })}
          </div>
        </nav>
      ) : null}

      {isMobile && menuOpen ? (
        <>
          <div className="drawer-backdrop" onClick={() => setMenuOpen(false)} />
          <div className="menu-sheet" role="dialog" aria-modal="true" aria-label={t('nav.menu')} ref={drawerRef}>
            <div className="menu-sheet__head">
              <div>
                <span className="menu-sheet__eyebrow">AREV</span>
                <strong className="menu-sheet__title">{t('nav.menu')}</strong>
              </div>
              <IconButton label={t('common.close')} onClick={() => setMenuOpen(false)}>
                <X size={18} />
              </IconButton>
            </div>

            <button type="button" className="menu-sheet__search" onClick={() => { setMenuOpen(false); setSearchOpen(true); }}>
              <Search size={16} aria-hidden />
              <span>{t('common.search')}</span>
            </button>

            <div className="menu-sheet__body">
              {groups.map((group) => (
                <section className="menu-sheet__group" key={group.id}>
                  <h2 className="menu-sheet__label">{t(group.labelKey)}</h2>
                  <ul className="menu-sheet__list">
                    {group.items.map((item) => (
                      <li key={item.to}>
                        <NavLink
                          to={item.to}
                          end={item.end}
                          className={({ isActive }) => `menu-sheet__item${isActive ? ' is-active' : ''}`}
                        >
                          <span className="menu-sheet__icon" aria-hidden>
                            <item.icon size={17} strokeWidth={1.8} />
                          </span>
                          <span>{t(item.labelKey)}</span>
                        </NavLink>
                      </li>
                    ))}
                  </ul>
                </section>
              ))}
            </div>

            <div className="menu-sheet__foot">
              {user ? (
                <>
                  <span className="menu-sheet__user">{user.displayName}</span>
                  <div className="row" style={{ gap: 8 }}>
                    <Button size="sm" variant="secondary" onClick={() => navigate('/profile')}>
                      {t('nav.profile')}
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={async () => {
                        await signOut();
                        push({ kind: 'info', title: t('common.signOut') });
                        navigate('/');
                      }}
                    >
                      {t('common.signOut')}
                    </Button>
                  </div>
                </>
              ) : (
                <Button size="sm" variant="primary" onClick={() => navigate('/auth')}>
                  {t('common.signIn')}
                </Button>
              )}
              <span className="menu-sheet__badge">
                <Badge tone="accent">{t('common.simulationMode')}</Badge>
              </span>
            </div>
          </div>
        </>
      ) : null}

      {searchOpen ? <CommandSearch onClose={() => setSearchOpen(false)} /> : null}
    </div>
  );
}

export function SiteFooter() {
  const { t } = usePrefs();
  return (
    <footer className="site-footer">
      <div>
        <div className="row" style={{ gap: 8, marginBottom: 4 }}>
          <span style={{ color: 'var(--accent)', display: 'grid', placeItems: 'center' }}>
            <SunMark size={18} ring={false} />
          </span>
          <strong style={{ letterSpacing: '0.16em', fontSize: 12, fontFamily: 'var(--font-brand)' }}>AREV</strong>
          <span className="faint" style={{ fontSize: 11 }}>Արև · {new Date().getFullYear()}</span>
        </div>
        <div>{t('brand.slogan')}</div>
      </div>
      <div className="site-footer__links">
        <Link to="/privacy">{t('footer.privacy')}</Link>
        <Link to="/terms">{t('footer.terms')}</Link>
        <Link to="/status">{t('footer.status')}</Link>
        <Link to="/docs">{t('footer.docs')}</Link>
        <Link to="/support">{t('nav.support')}</Link>
      </div>
      <div className="disclaimer-bar" style={{ flexBasis: '100%' }}>
        <strong>{t('common.simulationMode')}</strong> — {t('disclaimer.short')}{' '}
        <span className="faint">{t('disclaimer.long')}</span>
      </div>
    </footer>
  );
}
