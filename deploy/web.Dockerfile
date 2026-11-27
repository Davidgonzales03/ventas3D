# Tienda (React compilado) + Caddy: HTTPS automático, archivos subidos y proxy hacia Django.
FROM node:24-alpine AS compilar
WORKDIR /app
COPY frontend/package.json frontend/package-lock.json ./
RUN npm ci
COPY frontend/ ./
RUN npm run build

FROM caddy:2-alpine
COPY deploy/Caddyfile /etc/caddy/Caddyfile
COPY --from=compilar /app/dist /srv/app
