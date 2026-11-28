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

## 2. Render — gratuit, nom d'URL au choix

C'est la voie gratuite : Render héberge l'image Docker, l'URL est
`https://<nom-choisi>.onrender.com`.

1. Créer un compte sur <https://render.com> (aucune carte bancaire pour le plan
   gratuit), ou cliquer directement sur le bouton `Deploy to Render` du README.
2. **New** → **Blueprint** → connecter le dépôt GitHub `ASALA77722/AREV`.
   *Ne pas* choisir « Static Site » : AREV a un serveur (API + SQLite), il faut
   un **Web Service** — c'est ce que crée le Blueprint.
3. Render lit `render.yaml`. À l'étape de création, le champ **Name** fixe
   l'URL : `arev-test`, `arev-finance`, … (unique au niveau mondial, 4–63
   caractères, minuscules/chiffres/tirets). Le nom peut être modifié ensuite
   dans *Settings → Name*.
4. **Apply**. Le premier build prend 4–6 min (installation + compilation +
   image Docker).
5. `ADMIN_PASSWORD` et `DEMO_PASSWORD` sont générés automatiquement : les lire
   dans *Environment*. Les identifiants de démonstration affichés dans le README
   ne fonctionnent alors **pas** — utiliser ceux du dashboard.

> Blueprint et branche : `render.yaml` cible `main`. Tant que la PR n'est pas
> mergée, remplacer `branch: main` par `branch: arena/edce6c69-arev` (ou créer
> le service à la main via *New → Web Service* en sélectionnant cette branche).

**Limites du plan gratuit, à assumer pour une phase de test :**

- mise en veille après 15 min sans visite → premier chargement ~50 s ;
- pas de disque persistant → les données créées par un testeur sont perdues au
  redéploiement (les comptes `admin`/`demo` sont recréés à chaque démarrage) ;
- 750 h d'instance/mois, largement suffisant pour un service unique.

Pour conserver les données : plan `starter` (~7 $/mois), puis décommenter le
bloc `disk` de `render.yaml` et remettre `DATA_DIR=/data`.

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
