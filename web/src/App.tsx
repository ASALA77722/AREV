/**
 * AREV — routage. Chargement différé par page pour des bundles légers ;
 * écran de chargement discret et gestion des erreurs de rendu.
 */
import { lazy, Suspense, useEffect, useState } from 'react';
import { Route, Routes, useLocation } from 'react-router-dom';
import { Shell, ScrollToTop, SiteFooter } from './components/Shell';
import { SunMark } from './brand/Logo';
import { Button } from './components/ui';
import { ToastViewport, usePrefs } from './providers/app';

const Dashboard = lazy(() => import('./pages/Dashboard'));
const Markets = lazy(() => import('./pages/Markets'));
const AssetPage = lazy(() => import('./pages/AssetPage'));
const NewsPage = lazy(() => import('./pages/News'));
const ChartsPage = lazy(() => import('./pages/Charts'));
const RadarPage = lazy(() => import('./pages/Radar'));
const IntelligencePage = lazy(() => import('./pages/Intelligence'));
const PortfolioPage = lazy(() => import('./pages/Portfolio'));
const ComparePage = lazy(() => import('./pages/Compare'));
const MapPage = lazy(() => import('./pages/MapPage'));
const CalendarPage = lazy(() => import('./pages/Calendar'));
const LearnPage = lazy(() => import('./pages/Learn'));
const SupportPage = lazy(() => import('./pages/Support'));
const AuthPage = lazy(() => import('./pages/Auth'));
const ProfilePage = lazy(() => import('./pages/Profile'));
const SettingsPage = lazy(() => import('./pages/Settings'));
const AdminPage = lazy(() => import('./pages/Admin'));
const StatusPage = lazy(() => import('./pages/Status'));
const ReplayPage = lazy(() => import('./pages/Replay'));
const DnaPage = lazy(() => import('./pages/Dna'));
const ScamPage = lazy(() => import('./pages/Scam'));
const ExplorerPage = lazy(() => import('./pages/Explorer'));
const WhalesPage = lazy(() => import('./pages/Whales'));
const LegalPage = lazy(() => import('./pages/Legal'));
const DocsPage = lazy(() => import('./pages/Docs'));
const NotFound = lazy(() => import('./pages/NotFound'));

function PageLoader() {
  return (
    <div style={{ display: 'grid', placeItems: 'center', minHeight: '46vh', gap: 12 }}>
      <span style={{ color: 'var(--accent)', animation: 'arev-pulse 1.6s ease-in-out infinite' }}>
        <SunMark size={34} />
      </span>
      <span className="faint" style={{ fontSize: 12 }}>
        Loading…
      </span>
    </div>
  );
}

/** Écran d'introduction discret, une seule fois par session. */
function Intro({ onDone }: { onDone: () => void }) {
  useEffect(() => {
    const timer = setTimeout(onDone, 900);
    return () => clearTimeout(timer);
  }, [onDone]);
  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 200,
        background: 'var(--bg)',
        display: 'grid',
        placeItems: 'center',
        animation: 'arev-fade 400ms var(--ease) both',
      }}
      aria-hidden
    >
      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 10, color: 'var(--accent)' }}>
        <SunMark size={56} />
        <strong style={{ fontFamily: 'var(--font-brand)', letterSpacing: '0.28em', fontSize: 13, color: 'var(--text)' }}>AREV</strong>
      </div>
    </div>
  );
}

function RouteFallbackError({ message }: { message: string }) {
  return (
    <div style={{ padding: 40, textAlign: 'center' }}>
      <h2>Something went wrong</h2>
      <p className="dim" style={{ margin: '10px 0 16px' }}>{message}</p>
      <Button variant="primary" onClick={() => window.location.reload()}>Reload</Button>
    </div>
  );
}

export function App() {
  const [intro, setIntro] = useState(() => !sessionStorage.getItem('arev:intro'));
  const [error, setError] = useState<string | null>(null);
  usePrefs();
  useLocation();

  useEffect(() => {
    if (!intro) return;
    sessionStorage.setItem('arev:intro', '1');
  }, [intro]);

  useEffect(() => {
    const onRejection = (e: PromiseRejectionEvent) => {
      // Un rejet non géré ne doit jamais casser l'application.
      console.warn('[arev] unhandled rejection', e.reason);
    };
    window.addEventListener('unhandledrejection', onRejection);
    return () => window.removeEventListener('unhandledrejection', onRejection);
  }, []);

  if (error) return <RouteFallbackError message={error} />;

  return (
    <>
      {intro ? <Intro onDone={() => setIntro(false)} /> : null}
      <ScrollToTop />
      <ToastViewport />
      <Suspense fallback={<PageLoader />}>
        <Routes>
          <Route element={<Shell />}>
            <Route index element={<Dashboard />} />
            <Route path="markets" element={<Markets />} />
            <Route path="coins" element={<Markets />} />
            <Route path="coins/:id" element={<AssetPage />} />
            <Route path="news" element={<NewsPage />} />
            <Route path="charts" element={<ChartsPage />} />
            <Route path="radar" element={<RadarPage />} />
            <Route path="intelligence" element={<IntelligencePage />} />
            <Route path="portfolio" element={<PortfolioPage />} />
            <Route path="compare" element={<ComparePage />} />
            <Route path="map" element={<MapPage />} />
            <Route path="calendar" element={<CalendarPage />} />
            <Route path="learn" element={<LearnPage />} />
            <Route path="support" element={<SupportPage />} />
            <Route path="auth" element={<AuthPage />} />
            <Route path="profile" element={<ProfilePage />} />
            <Route path="settings" element={<SettingsPage />} />
            <Route path="admin" element={<AdminPage />} />
            <Route path="status" element={<StatusPage />} />
            <Route path="replay" element={<ReplayPage />} />
            <Route path="dna" element={<DnaPage />} />
            <Route path="scam" element={<ScamPage />} />
            <Route path="explorer" element={<ExplorerPage />} />
            <Route path="whales" element={<WhalesPage />} />
            <Route path="privacy" element={<LegalPage kind="privacy" />} />
            <Route path="terms" element={<LegalPage kind="terms" />} />
            <Route path="docs" element={<DocsPage />} />
            <Route path="*" element={<NotFound />} />
          </Route>
        </Routes>
      </Suspense>
    </>
  );
}

export { SiteFooter };
