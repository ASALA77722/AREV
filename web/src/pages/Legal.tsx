/**
 * AREV — pages légales (confidentialité, conditions).
 * Contenu sobre, orienté transparence ; doit être revu par un juriste avant
 * toute mise en production commerciale.
 */
import { ArrowLeft } from 'lucide-react';
import { Link } from 'react-router-dom';
import { usePrefs } from '../providers/app';
import { Alert, Card } from '../components/ui';

const PRIVACY: { title: string; body: string }[] = [
  {
    title: 'Données collectées',
    body: 'AREV stocke l’adresse e-mail, le nom affiché, un hachage scrypt du mot de passe, les préférences d’affichage, les favoris, les règles d’alerte, les portefeuilles virtuels et leurs transactions simulées, ainsi que les demandes de support. Aucune clé privée ni phrase de récupération n’est jamais demandée ou stockée.',
  },
  {
    title: 'Cookies et sessions',
    body: 'Un unique cookie de session HttpOnly, SameSite=Lax, contient un jeton opaque. Le serveur n’en stocke que le SHA-256. Le cookie n’est pas utilisé à des fins publicitaires et aucun traceur tiers n’est intégré.',
  },
  {
    title: 'Sous-traitants et fournisseurs',
    body: 'Les données de marché et les actualités sont obtenues côté serveur auprès de fournisseurs publics (CoinGecko, CoinPaprika, flux RSS). Votre adresse IP n’est pas transmise à ces fournisseurs par votre navigateur : les appels partent du serveur AREV.',
  },
  {
    title: 'Durée de conservation',
    body: 'Les sessions expirent après 7 jours. Les journaux d’audit sont conservés pour la sécurité du service. La suppression du compte efface en cascade favoris, alertes, portefeuilles, transactions et demandes de support.',
  },
  {
    title: 'Vos droits',
    body: 'Export complet de vos données au format JSON depuis Paramètres → Vos données. Suppression définitive du compte disponible au même endroit, avec confirmation du mot de passe.',
  },
  {
    title: 'Contact',
    body: 'Les demandes relatives aux données personnelles peuvent être adressées via le centre de support, catégorie « Account ».',
  },
];

const TERMS: { title: string; body: string }[] = [
  {
    title: 'Objet du service',
    body: 'AREV est une plateforme d’information et de pédagogie financière. Elle ne fournit aucun service de paiement, de change, de courtage, de conservation d’actifs numériques ou de transfert de fonds.',
  },
  {
    title: 'Absence de conseil en investissement',
    body: 'Aucun contenu d’AREV ne constitue une recommandation personnalisée, une offre ou une sollicitation. Les analyses décrivent des données observées et leur méthode de calcul.',
  },
  {
    title: 'Exactitude des données',
    body: 'Les données proviennent de fournisseurs tiers et peuvent être retardées, incomplètes ou indisponibles. Chaque valeur affiche sa source et son horodatage. AREV ne remplace jamais une donnée indisponible par une valeur inventée ; il indique explicitement l’absence de données.',
  },
  {
    title: 'Portefeuille virtuel',
    body: 'Le Portfolio Lab fonctionne exclusivement avec de l’argent fictif. Aucun actif réel n’est acheté, vendu, détenu ou transféré. Les performances simulées ne préjugent pas des performances futures.',
  },
  {
    title: 'Risques',
    body: 'Les crypto-actifs sont extrêmement volatils. Vous pouvez perdre tout ou partie de votre capital. Vérifiez toujours les informations à la source officielle avant toute décision.',
  },
  {
    title: 'Utilisation acceptable',
    body: 'Il est interdit de tenter d’accéder sans autorisation aux systèmes, de perturber le service, d’extraire massivement les données au-delà des limites de débit, ou d’utiliser AREV à des fins illicites.',
  },
  {
    title: 'Propriété intellectuelle',
    body: 'La marque, le logo et l’interface AREV sont protégés. Les titres et résumés d’actualités renvoient à leurs médias d’origine ; les articles ne sont pas reproduits intégralement.',
  },
];

export default function LegalPage({ kind }: { kind: 'privacy' | 'terms' }) {
  const { t, prefs } = usePrefs();
  const sections = kind === 'privacy' ? PRIVACY : TERMS;
  return (
    <div style={{ maxWidth: 820 }}>
      <Link to="/" className="row faint" style={{ fontSize: 12, marginBottom: 16, gap: 5 }}>
        <ArrowLeft size={13} /> {t('error.goHome')}
      </Link>
      <h1 style={{ marginBottom: 6 }}>{kind === 'privacy' ? t('footer.privacy') : t('footer.terms')}</h1>
      <p className="page-head__sub" style={{ marginBottom: 16 }}>
        {t('legal.lastUpdated', { date: new Date().toISOString().slice(0, 10) })}
      </p>
      {prefs.locale !== 'fr' ? <Alert tone="info">{t('content.referenceNotice')}</Alert> : null}
      <Alert tone="warn">
        Ce document est fourni à titre informatif et doit être revu par un conseil juridique avant toute exploitation
        commerciale, notamment au regard du RGPD et des réglementations MiCA.
      </Alert>
      <div className="stack" style={{ gap: 12, marginTop: 16 }}>
        {sections.map((s) => (
          <Card key={s.title}>
            <h3 style={{ fontSize: 14, marginBottom: 6 }}>{s.title}</h3>
            <p style={{ fontSize: 12.5, color: 'var(--text-dim)', lineHeight: 1.75 }}>{s.body}</p>
          </Card>
        ))}
      </div>
    </div>
  );
}
