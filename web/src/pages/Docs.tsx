/**
 * AREV — documentation technique intégrée (extrait navigable).
 * Le détail complet est dans /docs/*.md du dépôt.
 */
import { BookOpen, ExternalLink } from 'lucide-react';
import { usePrefs } from '../providers/app';
import { Alert, Badge, Card, CardHead } from '../components/ui';

const SECTIONS = [
  {
    title: 'Architecture',
    body: 'Monorepo npm workspaces : packages/shared (types, i18n, formatage), server (Express + TypeScript, SQLite/node:sqlite isolé derrière src/db), web (React 18 + Vite + TypeScript).',
    files: ['docs/ARCHITECTURE.md'],
  },
  {
    title: 'Données et provenance',
    body: 'Chaque valeur transporte source, horodatage et statut. Modes live / demo / hybrid. Aucune valeur inventée ; voir les règles détaillées.',
    files: ['docs/DATA.md'],
  },
  {
    title: 'Sécurité',
    body: 'scrypt + sel, sessions à jeton haché, CSRF double soumission, contrôle d’origine, limitation de débit, RBAC serveur, journal d’audit.',
    files: ['docs/SECURITY.md'],
  },
  {
    title: 'API',
    body: 'Endpoints REST documentés par domaine : auth, marchés, actualités, portefeuille, support, administration, intelligence.',
    files: ['docs/API.md'],
  },
  {
    title: 'Tests',
    body: 'Tests serveur (vitest) : crypto, analytics, formatage, news parsing, déduplication, portefeuille, permissions. Tests client : formatage et composants critiques.',
    files: ['docs/TESTING.md'],
  },
];

export default function DocsPage() {
  const { t, prefs } = usePrefs();
  return (
    <div style={{ maxWidth: 900 }}>
      <div className="page-head">
        <div>
          <span className="eyebrow">{t('footer.docs')}</span>
          <h1 style={{ marginTop: 6 }}>{t('footer.docs')}</h1>
          <p className="page-head__sub">{t('docs.subtitle')}</p>
          {prefs.locale !== 'fr' ? <Alert tone="info">{t('content.referenceNotice')}</Alert> : null}
        </div>
      </div>
      <Alert tone="info">
        AREV is an open, documented codebase. The files below live in <code>/docs</code> at the repository root.
      </Alert>
      <div className="grid grid--2" style={{ marginTop: 16 }}>
        {SECTIONS.map((s) => (
          <Card key={s.title}>
            <CardHead title={s.title} icon={<BookOpen size={15} />} />
            <p style={{ fontSize: 12.5, color: 'var(--text-dim)', lineHeight: 1.7 }}>{s.body}</p>
            <div className="row row--wrap" style={{ gap: 6, marginTop: 8 }}>
              {s.files.map((f) => (
                <Badge key={f} tone="neutral">
                  {f}
                </Badge>
              ))}
            </div>
          </Card>
        ))}
      </div>
    </div>
  );
}
