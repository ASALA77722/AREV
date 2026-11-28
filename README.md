# AREV — THE FUTURE OF DIGITAL FINANCE.

**Արև** (« soleil » en arménien). Plateforme internationale d'information et de
pédagogie sur les marchés crypto et la finance.

> AREV est une plateforme **purement informative et éducative**. Elle ne propose
> ni dépôt, ni retrait, ni achat/vente d'actifs réels, ni conservation, ni
> transfert de fonds. Aucun contenu ne constitue un conseil en investissement.

---

## Sommaire

1. [Démarrage rapide](#démarrage-rapide)
2. [Architecture](#architecture)
3. [Fonctionnalités](#fonctionnalités)
4. [Principes de données](#principes-de-données)
5. [Sécurité](#sécurité)
6. [i18n](#i18n)
7. [Tests](#tests)
8. [Configuration](#configuration)
9. [Documentation détaillée](#documentation-détaillée)
10. [Limites connues](#limites-connues)

---

## Démarrage rapide

Prérequis : **Node ≥ 22.5** (le serveur utilise `node:sqlite`, intégré à Node 22).

```bash
npm install

# Terminal 1 — API (port 4000)
npm run dev:server

# Terminal 2 — frontend (port 5173, proxy /api → 4000)
npm run dev:web
```

Ouvrir <http://localhost:5173>. En développement, le navigateur n'appelle que des
URL **relatives** (`/api/...`) ; Vite proxifie vers l'API. C'est ce qui permet au
site de fonctionner derrière le proxy de prévisualisation.

Production :

```bash
npm run build     # shared → server → web
npm start         # l'API sert aussi le SPA compilé sur :4000
```

Comptes de démonstration (créés au démarrage) :

| Rôle  | E-mail                | Mot de passe      |
|-------|-----------------------|-------------------|
| Admin | `admin@arev.finance`  | `Arev!Admin-2026` |
| User  | `demo@arev.finance`   | `Arev!Demo-2026`  |

---

## Architecture

```
packages/shared   types, formatage (Intl), dictionnaires i18n (9 langues)
server            API Express + TypeScript, SQLite (node:sqlite), providers, services
web               React 18 + TypeScript + Vite, lightweight-charts
```

- **API** : Express 4, validation Zod, erreurs normalisées, cache persistant,
  limitation de débit, journal d'audit.
- **Base** : `node:sqlite` derrière `server/src/db/index.ts` (schéma PostgreSQL
  documenté dans `docs/ARCHITECTURE.md` pour une migration sans réécriture des
  services).
- **Providers** : clients HTTP découplés (CoinGecko, CoinPaprika, flux RSS),
  interchangeables par variable d'environnement, avec repli explicite.
- **Frontend** : routes chargées à la demande (28 routes), cache de requêtes
  déduplicaté, sondage respectueux de l'onglet actif.

Détails : [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md).

---

## Fonctionnalités

| Rubrique | État | Où |
|---|---|---|
| Accueil / tableau de bord personnalisable | ✅ | `/` |
| Marchés, toutes les cryptomonnaies (193 actifs, pagination) | ✅ | `/markets`, `/coins` |
| Fiche actif (onglets, provenance par donnée) | ✅ | `/coins/:id` |
| Actualités + News Impact (sans causalité) | ✅ | `/news` |
| Radar de signaux (source, fraîcheur, confiance) | ✅ | `/radar` |
| Intelligence (analyses explicables, moteur déterministe) | ✅ | `/intelligence` |
| Graphiques professionnels (bougies, indicateurs, plein écran, configs sauvegardées) | ✅ | `/charts` |
| Portefeuille virtuel (SIMULATION, frais, CSV, reset, scénarios) | ✅ | `/portfolio` |
| Comparateur (≤ 10 actifs, matrice de corrélation) | ✅ | `/compare` |
| Market Map (secteurs, réseaux) | ✅ | `/map` |
| Calendrier économique | ✅ | `/calendar` |
| Centre d'apprentissage (9 leçons, glossaire, quiz, parcours) | ✅ | `/learn` |
| Support (FAQ, tickets, sécurité) | ✅ | `/support` |
| Profil, Paramètres (thème, accent, langue, devise, RGPD) | ✅ | `/profile`, `/settings` |
| Espace admin (rôles, tickets, services, audit) | ✅ | `/admin` |
| Crypto DNA, Scam Signals, Whale Tracker, Explorer, Replay | ✅ avec limites déclarées | `/dna`, `/scam`, `/whales`, `/explorer`, `/replay` |
| Mentions légales, documentation | ✅ | `/privacy`, `/terms`, `/docs` |

Chaque écran documente ce qu'il mesure, d'où vient la donnée et ce qu'il ne peut
pas conclure. Voir [`docs/FEATURES.md`](docs/FEATURES.md).

---

## Principes de données

Ces règles sont appliquées dans le code et vérifiées par les tests :

1. **Provenance obligatoire** : chaque valeur transporte `source`, `fetchedAt`,
   `status` (`live` / `cached` / `stale` / `synthetic` / `unavailable`).
2. **Aucune invention** : une donnée indisponible s'affiche « indisponible » —
   jamais `0`, jamais une estimation silencieuse.
3. **Mode démonstration explicite** : si un fournisseur est injoignable en mode
   `hybrid`, les données synthétiques sont étiquetées `DEMO` sur chaque valeur.
4. **Identité d'un actif** : jamais par symbole seul — identifiant canonique +
   réseaux + adresse de contrat. Les articles d'actualité référencent
   `{ symbol, assetId }`.
5. **Pas de causalité** : News Impact affiche la variation observée autour de la
   publication et rappelle l'absence de preuve causale.
6. **Pas de recommandation** : les signaux décrivent une observation statistique,
   jamais une instruction d'achat ou de vente.
7. **Pas d'identité déduite** : Whale Tracker n'attribue jamais un portefeuille à
   une personne ou une entité.
8. **Pas de garantie de sécurité** : Scam Signals liste des vérifications avec
   leurs limites ; un contrôle indisponible n'est jamais présenté comme « sûr ».

Détails : [`docs/DATA.md`](docs/DATA.md).

---

## Sécurité

- Mots de passe : **scrypt** + sel unique (jamais de mot de passe en clair).
- Sessions : jeton aléatoire 256 bits, cookie `HttpOnly` `SameSite=Lax`, seul le
  SHA-256 est stocké ; expiration 7 jours ; révocation à la déconnexion et au
  changement de rôle.
- **CSRF** : jeton par session, requis sur toute mutation, comparé à temps constant.
- **Contrôle d'origine** sur les requêtes mutantes (mêmes-origine, `PUBLIC_URL`,
  domaines de prévisualisation).
- **RBAC** serveur (`user` / `moderator` / `admin`), jamais basé sur l'UI seule.
- Limitation de débit par IP et par route sensible, verrouillage progressif de la
  connexion.
- En-têtes de sécurité (nosniff, frame-options, CSP, referrer-policy, permissions-policy).
- Journal d'audit des actions sensibles.
- Aucune clé d'API exposée au navigateur : tous les appels fournisseurs partent
  du serveur.

Détails : [`docs/SECURITY.md`](docs/SECURITY.md).

---

## i18n

9 locales : `en`, `fr`, `es`, `de`, `it`, `pt`, `hy` (arménien), `ar` (RTL), `ru`.
Chaque dictionnaire est typé `Record<MessageKey, string>` : une clé manquante
casse le typecheck. Le formatage monétaire / numérique / de dates suit la locale
via `Intl`. Le slogan de marque reste non traduit.

---

## Mise en ligne

[![Deploy to Render](https://render.com/images/deploy-to-render-button.svg)](https://render.com/deploy?repo=https://github.com/ASALA77722/AREV)

Un clic : Render lit `render.yaml` (plan gratuit, Docker, healthcheck) et demande
seulement le **nom du service**, qui devient l'adresse
`https://<nom>.onrender.com`. Le premier build prend 6 à 10 minutes.
Détails et alternatives (Fly.io, VPS, Docker local) : [`docs/DEPLOY.md`](docs/DEPLOY.md).


Un seul processus sert l'API et la SPA. Trois chemins documentés dans
[`docs/DEPLOY.md`](docs/DEPLOY.md) : image Docker (`Dockerfile`), blueprint Render
(`render.yaml`), Fly.io (`fly.toml`). Node ≥ 22.5 requis (module `node:sqlite`),
volume persistant pour SQLite monté sur `/data`.

```bash
docker build -t arev . && docker run -p 4000:4000 -v arev-data:/data arev
```

La CI GitHub (`.github/workflows/ci.yml`) rejoue typecheck, tests, build **et**
construit l'image pour vérifier qu'elle répond réellement (`/api/health`, SPA).

## Tests

```bash
npm test               # shared + server + web (214 tests)
npm run typecheck      # les 3 workspaces
npm run e2e            # parcours complet sur l'API démarrée
```

| Suite | Fichiers | Contenu |
|---|---|---|
| `packages/shared/test` | 1 | formatage, complétude des 9 dictionnaires, absence de libellé non traduit (14 tests) |
| `server/test` | 5 | indicateurs techniques, sécurité crypto, parsing/dédup news, cohérence du catalogue, API d'intégration, configuration (112 tests) |
| `web/src/test` | 8 | rendu des 28 routes (avec vraies réponses API capturées), comportements, garanties de conformité, accessibilité, formulaires, interactions, préférences, navigation mobile et états d’erreur (86 tests) |

Les tests frontend utilisent des **fixtures capturées depuis le serveur réel**
(`npm run test:api` régénère `web/src/test/fixtures.ts`), pas des données
inventées à la main.

Détails : [`docs/TESTING.md`](docs/TESTING.md).

---

## Configuration

Variables principales (voir `server/src/config.ts`) :

| Variable | Défaut | Rôle |
|---|---|---|
| `PORT` | `4000` | port HTTP |
| `DATA_MODE` | `hybrid` | `live` \| `demo` \| `hybrid` |
| `DATA_DIR` / `DB_PATH` | `data/` | emplacement SQLite |
| `COINGECKO_API_KEY` | — | active le fournisseur principal |
| `COINPAPRIKA_API_KEY` | — | fournisseur de secours |
| `PUBLIC_URL` | `http://localhost:4000` | origine autorisée supplémentaire |
| `SEED_DEMO` | `true` | crée les comptes de démonstration |
| `ADMIN_EMAIL` / `ADMIN_PASSWORD` | voir config | compte admin |

Un modèle `.env.example` est fourni.

---

## Documentation détaillée

- [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md) — couches, décisions, schéma SQL/PostgreSQL
- [`docs/API.md`](docs/API.md) — endpoints, enveloppes, erreurs, codes
- [`docs/DATA.md`](docs/DATA.md) — providers, provenance, modes, limites
- [`docs/SECURITY.md`](docs/SECURITY.md) — modèle de menaces et contrôles
- [`docs/FEATURES.md`](docs/FEATURES.md) — chaque écran, ce qu'il fait, ce qu'il ne fait pas
- [`docs/TESTING.md`](docs/TESTING.md) — stratégie et couverture

---

## Limites connues

Ces limites sont **affichées dans l'interface**, jamais masquées :

1. **SQLite au lieu de PostgreSQL.** L'environnement d'exécution ne fournit pas de
   serveur PostgreSQL et `better-sqlite3` ne se compile pas ; `node:sqlite` est
   intégré. La couche d'accès isole le dialecte ; le schéma PostgreSQL cible est
   documenté.
2. **Fournisseurs de marché injoignables depuis l'environnement de développement.**
   Les clients HTTP sont écrits et prêts (clé d'API par variable d'environnement) ;
   en l'absence de clé, le mode `hybrid` sert un jeu synthétique étiqueté `DEMO`.
3. **Données on-chain indisponibles.** Explorer, Whale Tracker et les contrôles de
   contrat exigent un indexeur payant. Ces écrans affichent leur état
   d'intégration et renvoient vers les explorateurs officiels plutôt que
   d'inventer des blocs ou des transactions.
4. **Assistant IA désactivé par défaut** (`aiEnabled: false`, moteur
   `deterministic-rules`). Aucun appel modèle n'est simulé.
5. **Calendrier économique de référence synthétique** : les API de calendrier
   exigent une licence commerciale ; les entrées sont étiquetées `synthetic`.
6. **E-mails transactionnels non configurés** (pas de SMTP). La réinitialisation
   de mot de passe renvoie un jeton en développement et le dit explicitement.

---

© AREV. Plateforme d'information et de pédagogie. Aucun service financier réglementé.
