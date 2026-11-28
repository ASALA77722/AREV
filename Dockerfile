# ── AREV — image de production (SPA + API dans un seul processus) ────────────
# Node 22 est requis : le serveur utilise `node:sqlite` (modules intégrés).
FROM node:22-bookworm-slim AS build

WORKDIR /app
ENV npm_config_update_notifier=false

# Les manifestes d'abord : la couche de dépendances est réutilisée tant qu'elles
# ne changent pas.
COPY package.json package-lock.json ./
COPY packages/shared/package.json packages/shared/
COPY server/package.json server/
COPY web/package.json web/
RUN npm ci

# Puis le code et la compilation (shared → server → web).
COPY packages ./packages
COPY server ./server
COPY web ./web
COPY scripts ./scripts
# Empreinte lisible par /api/health : identifie le code réellement déployé.
ARG GIT_COMMIT=inconnu
RUN printf 'export const BUILD = { revision: "%s", builtAt: "%s" };\n' \
      "$(echo $GIT_COMMIT | cut -c1-7)" "$(date -u +%Y-%m-%dT%H:%M:%SZ)" > server/src/build-info.ts
RUN npm run build

# ── Image d'exécution ───────────────────────────────────────────────────────
FROM node:22-bookworm-slim AS runtime

WORKDIR /app
ENV NODE_ENV=production \
    PORT=4000 \
    HOST=0.0.0.0 \
    DATA_DIR=/data \
    TRUST_PROXY=true

COPY --from=build /app/package.json /app/package-lock.json ./
COPY --from=build /app/packages/shared/package.json ./packages/shared/
COPY --from=build /app/server/package.json ./server/
COPY --from=build /app/web/package.json ./web/
COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/packages/shared/dist ./packages/shared/dist
COPY --from=build /app/server/dist ./server/dist
COPY --from=build /app/web/dist ./web/dist

# SQLite : volume persistant, l'image reste sans état.
RUN mkdir -p /data && chown -R node:node /data /app
VOLUME ["/data"]
USER node

EXPOSE 4000
HEALTHCHECK --interval=30s --timeout=4s --start-period=15s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:'+(process.env.PORT||4000)+'/api/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"

CMD ["node", "--no-warnings", "server/dist/index.js"]
