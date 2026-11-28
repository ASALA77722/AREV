# Tests

## Lancement

```bash
npm test           # les trois workspaces
npm run typecheck  # shared, server, web
```

## Répartition

| Suite | Fichier | Ce qui est vérifié |
|---|---|---|
| shared | `packages/shared/test/format.test.ts` | formatage monétaire / numérique / dates par locale ; tiret pour absence ; complétude et non-vacuité des 9 dictionnaires ; non-recopie de l'anglais |
| server — analyse | `server/test/analytics.test.ts` | SMA, EMA, RSI (bornes, cas extrêmes), MACD, Bollinger, VWAP, volatilité, corrélation (±1, cas indéfini), tendance, anomalies, niveaux de confiance |
| server — sécurité | `server/test/security.test.ts` | sel unique, vérification, hachage corrompu, politique de mot de passe, jetons, SHA-256, comparaison à temps constant, unicité des ids |
| server — actualités | `server/test/news.test.ts` | parsing RSS et Atom, entités, source, dates invalides, flux vide, catégorisation, détection d'actifs avec identifiant unique, déduplication URL/titre/quasi-doublon, tri |
| server — cohérence | `server/test/alerts.test.ts` | 193 actifs, ids uniques, prix plausibles, `prix × offre ≈ capitalisation`, plafond d'offre, étiquetage synthétique, dominances, bougies valides et croissantes, signaux (métrique, fenêtre, confiance, absence de langage de conseil), actualités datées avec URL, calendrier, baleines sans identité |
| server — configuration | `server/test/config.test.ts` | résolution du `.env` (répertoire courant puis racine du dépôt) |
| server — API | `server/test/api.test.ts` | 45 cas : santé, en-têtes de sécurité, enveloppes et provenance, pagination, tri et recherche (8 cas), 404/422, connexion et CSRF (3 cas), sessions, RBAC (4 cas), portefeuille (7 cas dont IDOR et CSV) et sa référence de performance, support (3 cas), intelligence et provenance (3 cas), quota (1 cas), cohérence du jeu de démonstration (prix × offre ≈ capitalisation, aucune valeur absurde) |
| web — routage | `web/src/test/routes.test.tsx` | les 28 routes rendues dans le vrai routeur avec les vrais providers : aucune erreur console, page non vide, contenu attendu, variante mobile |
| web — comportement | `web/src/test/behaviour.test.tsx` | valeur globale + provenance, absence de bouton sans libellé, filtre de recherche, bannière de simulation, signaux sans recommandation, moteur déterministe, panne fournisseur → « indisponible » sans chiffre inventé, garanties Scam/Whales, langue arabe RTL, accent personnalisé |
| web — accessibilité | `web/src/test/accessibility.test.tsx` | pour 23 routes : présence d'un `h1`, lien d'évitement, nom accessible sur chaque bouton, étiquette sur chaque champ, attribut `alt` sur chaque image |
| web — formulaires | `web/src/test/forms.test.tsx` | ouverture réelle des modales (portefeuille, graphiques, support) puis absence de champ non étiqueté, y compris dans les modales |
| web — navigation mobile | `web/src/test/mobile-drawer.test.tsx` | tiroir mobile : ouverture, focus piégé, fermeture par Échap, verrouillage du défilement, accès aux routes secondaires |
| web — erreurs | `web/src/test/errors.test.tsx` | panne d’API : message visible + action de reprise, catalogue indisponible sans valeur inventée |
| web — interactions | `web/src/test/interactions.test.tsx` | personnalisation du tableau de bord (masquage, persistance, réinitialisation), palette ⌘K/Ctrl+K (filtre, fermeture Échap), création réelle d'une alerte et d'un portefeuille virtuel |

Total : **122 tests serveur/shared + 86 tests frontend = 208 tests**.

## Mise en ligne (préview Arena)

```bash
cp .env.example .env      # puis renseigner PUBLIC_URL, ADMIN_PASSWORD…
npm run build && npm start   # un seul processus : SPA + API sur :4000
```

`server/src/config.ts` lit le `.env` du répertoire courant **puis** celui de la
racine du dépôt : les scripts npm du workspace démarrent le serveur depuis
`server/`, un fichier placé à la racine serait sinon ignoré en silence (mode,
chemins, cookies `Secure` et HSTS restaient aux valeurs de développement).

En production derrière le proxy HTTPS : `TRUST_PROXY=true`, `COOKIE_SECURE=true`,
`PUBLIC_URL=https://<hôte-public>`. Les valeurs de démonstration restent
étiquetées `DEMO`/`synthetic` à l'écran, sans exception.

## Prévisualisation

Deux serveurs suffisent : l'API (`npm run dev:server`, port 4000) et Vite
(`npm run dev:web`, port 5173) qui proxyfie `/api` vers l'API. Vite écoute sur
`0.0.0.0` et accepte tous les hôtes (`allowedHosts: true`), donc la préview Arena
fonctionne sans réglage supplémentaire. Le plugin `arev-resolve-ts-from-js` de
`web/vite.config.ts` résout les imports `./x.js` du paquet partagé vers `x.ts` :
sans lui, Vite sert l'index HTML à la place du module et la page reste blanche.

## Parcours de bout en bout

```bash
npm run dev:server            # ou npm run build && npm start
npm run e2e                   # 25 vérifications sur l'API réelle
BASE_URL=http://127.0.0.1:5173 npm run e2e   # via le proxy Vite
```

`scripts/e2e-flow.mjs` exerce un parcours complet : connexion, données publiques,
favoris, alerte, ordre simulé, export CSV, configuration de graphique, ticket de
support, réinitialisation et révocation de session.

## Fixtures

Les tests frontend n'utilisent pas de données inventées : `scripts/capture-fixtures.mjs`
interroge l'API réelle et écrit `web/src/test/fixtures.ts`.

```bash
npm run dev:server      # terminal 1
npm run test:api        # régénère les fixtures
npm test
```

Les fixtures sont **datées** ; en cas d'évolution du contrat d'API, régénérer.

## Substituts de navigateur

- `web/src/test/lightweight-charts.ts` remplace le moteur de graphique : jsdom
  n'a ni canvas ni mesure de texte, le vrai moteur lève une erreur d'axe.
  Les calculs d'indicateurs sont testés côté serveur sur les fonctions pures.
- `server/test/support/sqlite-shim.ts` permet à Vite de charger le module
  intégré `node:sqlite` (alias dans `server/vitest.config.ts`). Le code testé
  reste celui de production.

## Ce qui n'est pas couvert

- Rendu pixel-perfect, captures d'écran et glisser-déposer réel des widgets : ces
  contrôles exigent un navigateur avec canvas, absent de l'environnement
  d'exécution (voir § Substituts). La navigation a été vérifiée par requêtes
  HTTP sur les 28 routes du serveur de développement et du build de production ;
- tests de charge et de résilience multi-instances ;
- parcours d'e-mails transactionnels (SMTP non configuré).
