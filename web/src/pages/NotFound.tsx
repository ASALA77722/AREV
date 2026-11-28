import { Link } from 'react-router-dom';
import { Compass } from 'lucide-react';
import { usePrefs } from '../providers/app';
import { SunMark } from '../brand/Logo';

export default function NotFound() {
  const { t } = usePrefs();
  return (
    <div style={{ display: 'grid', placeItems: 'center', minHeight: '58vh', textAlign: 'center' }}>
      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 12 }}>
        <span style={{ color: 'var(--accent)', opacity: 0.85 }}>
          <SunMark size={48} />
        </span>
        <h1 style={{ fontSize: 30, letterSpacing: '-0.02em' }}>404</h1>
        <p className="dim" style={{ margin: 0 }}>{t('error.notFound')}</p>
        <p className="faint" style={{ fontSize: 12.5, margin: 0, maxWidth: 380 }}>{t('error.notFoundBody')}</p>
        <div className="row" style={{ gap: 8, marginTop: 6 }}>
          <Link to="/" className="btn btn--primary btn--sm">{t('error.goHome')}</Link>
          <Link to="/markets" className="btn btn--secondary btn--sm">
            <Compass size={14} /> {t('nav.markets')}
          </Link>
        </div>
      </div>
    </div>
  );
}
