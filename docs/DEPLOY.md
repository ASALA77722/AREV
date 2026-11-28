# Déploiement d'AREV

AREV est **un seul processus** : Express sert l'API `/api/*` et le build statique
de la SPA (`web/dist`) avec repli sur `index.html`. Aucun service séparé, aucun
appel réseau du navigateur vers un autre hôte.

## Prérequis

- Node **≥ 22.5** (le serveur s'appuie sur `node:sqlite`), ou Docker.
- Un volume persistant pour le fichier SQLite (`/data` dans l'image).

## Variables d'environnement

| Variable | Rôle | Production |
| --- | --- | --- |
| `NODE_ENV` | active HSTS et les cookies `Secure` | `production` |
| `PORT` / `HOST` | écoute | `4000` / `0.0.0.0` |
| `DATA_DIR` | dossier SQLite | `/data` |
| `DATA_MODE` | `live` / `demo` / `hybrid` | `hybrid` |
| `PUBLIC_URL` | origine publique (origin guard, exports) | URL du service |
| `TRUST_PROXY` | lit `X-Forwarded-*` derrière le proxy TLS | `true` |
| `COOKIE_SECURE` | force le cookie `Secure` | `true` |
| `ADMIN_PASSWORD` | compte administrateur initial | **à définir** |
| `DEMO_PASSWORD` | compte de démonstration | **à définir** |
| `COINGECKO_API_KEY` | données réelles (facultatif) | clé si disponible |
| `RATE_LIMIT_ANON` / `RATE_LIMIT_AUTH` | requêtes/min | `900` / `1800` |

Sans `ADMIN_PASSWORD` ni `DEMO_PASSWORD`, le serveur démarre avec les mots de
passe documentés dans le README **et le signale dans ses journaux**. À changer
avant toute exposition publique.

## 1. Docker (recommandé)

```bash
docker build -t arev .
docker run -d --name arev -p 4000:4000 \
  -v arev-data:/data \
  -e PUBLIC_URL=https://arev.example.com \
  -e ADMIN_PASSWORD='…' -e DEMO_PASSWORD='…' \
  arev
```

L'image expose un `HEALTHCHECK` sur `/api/health`, tourne en utilisateur `node`
et ne contient ni sources TypeScript ni dépendances de développement.

## 2. Render (bouton « New Blueprint »)

1. Pousser ce dépôt sur GitHub.
2. Render → **New** → **Blueprint** → sélectionner le dépôt.
3. `render.yaml` décrit le service : Docker, disque 1 Go monté sur `/data`,
   `ADMIN_PASSWORD` généré automatiquement, healthcheck `/api/health`.
4. Renseigner `PUBLIC_URL` avec l'URL Render (puis redéployer).

Plan `starter` requis pour les disques persistants. Sans disque, SQLite vit dans
le système de fichiers éphémère : comptes et portefeuilles sont perdus à chaque
redéploiement.

## 3. Fly.io

```bash
fly launch --no-deploy            # lit fly.toml
fly volumes create arev_data --size 1 --region cdg
fly secrets set ADMIN_PASSWORD='…' DEMO_PASSWORD='…' PUBLIC_URL='https://arev.fly.dev'
fly deploy
```

## 4. VPS classique (pm2 ou systemd)

```bash
git clone https://github.com/ASALA77722/AREV && cd AREV
npm ci && npm run build
cp .env.example .env      # renseigner PUBLIC_URL et les mots de passe
sudo -u arev env $(grep -v '^#' .env | xargs) node server/dist/index.js
```

Placer Nginx/Caddy devant avec TLS : le serveur fait confiance au proxy
(`TRUST_PROXY=true`) et émet HSTS en production.

## Vérifications après déploiement

```bash
curl -fsS https://<hôte>/api/health          # {"data":{"status":"ok",…}}
curl -fsS https://<hôte>/api/providers       # reachable: true/false, jamais inventé
BASE_URL=https://<hôte> node scripts/e2e-flow.mjs   # 25 vérifications
```

Le parcours e2e crée un compte, une alerte, un ordre simulé, un ticket et
révoque la session : s'il passe, l'instance est fonctionnelle de bout en bout.

## Ce que le déploiement ne règle pas

- **Données réelles** : sans `COINGECKO_API_KEY` (ou depuis un réseau capable de
  joindre les fournisseurs), l'application affiche le jeu de démonstration,
  étiqueté `DEMO`/`synthetic` sur chaque valeur. La page `/status` le montre.
- **Paiements, e-mails transactionnels, 2FA par SMS** : hors périmètre.
- **Sauvegardes** : le volume `/data` n'est pas sauvegardé automatiquement ;
  prévoir une copie de `arev.db` (et `-wal`).
