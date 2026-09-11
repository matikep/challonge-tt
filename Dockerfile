# Taca-Taca para Coolify.
#
# En Coolify: Build Pack = Dockerfile · Ports Exposes = 3000 ·
# Persistent Storage montado en /data (si no, cada redeploy borra el torneo).

# --- Compilación: React + Vite -------------------------------------------------
FROM node:22-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
RUN npm run check && npm run build

# --- Ejecución: solo Node, sin dependencias ------------------------------------
# El servidor usa únicamente la biblioteca estándar; React y Vite se quedan en
# la etapa de compilación.
FROM node:22-alpine
WORKDIR /app
ENV NODE_ENV=production \
    PORT=3000 \
    DATA_DIR=/data
COPY package.json server.mjs ./
COPY server ./server
COPY src/state ./src/state
COPY --from=build /app/dist ./dist
# El volumen de Coolify hereda este dueño la primera vez que se monta
RUN mkdir -p /data && chown node:node /data
USER node
EXPOSE 3000
CMD ["node", "server.mjs"]
