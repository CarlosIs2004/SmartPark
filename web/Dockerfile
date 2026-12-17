# Web image: static build served by nginx, which also routes /api/* to the
# services (the same prefixes the Vite proxy and the future gateway use).
# Build context: web
FROM node:24-alpine AS compilar
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY index.html tsconfig.json vite.config.ts ./
COPY public ./public
COPY src ./src
COPY scripts ./scripts
RUN node scripts/copiar-ocr.mjs && npx vite build

FROM nginx:1.29-alpine
# The nginx image runs envsubst on /etc/nginx/templates/*.template at start.
ENV IDENTIDAD_URL=http://identidad:3000 PARQUEO_URL=http://parqueo:3001 \
    MAPAS_URL=http://mapas:3002
COPY nginx.conf.template /etc/nginx/templates/default.conf.template
COPY --from=compilar /app/dist /usr/share/nginx/html
EXPOSE 80
HEALTHCHECK --interval=10s --timeout=3s --retries=6 \
  CMD wget -q -O /dev/null http://127.0.0.1/ || exit 1
