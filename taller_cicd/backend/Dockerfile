# Identidad service image. Build context: taller_cicd/backend
FROM node:24-alpine AS compilar
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY nest-cli.json tsconfig.json tsconfig.build.json ./
COPY src ./src
RUN npm run build && npm prune --omit=dev

FROM node:24-alpine
ENV NODE_ENV=production PORT=3000
WORKDIR /app
COPY --from=compilar --chown=node:node /app/node_modules ./node_modules
COPY --from=compilar --chown=node:node /app/dist ./dist
COPY --chown=node:node package.json ./
USER node
EXPOSE 3000
# /auth/perfil answers 401 without a token: any answer below 500 means it is up.
HEALTHCHECK --interval=10s --timeout=3s --start-period=20s --retries=6 \
  CMD node -e "fetch('http://127.0.0.1:'+process.env.PORT+'/auth/perfil').then(r=>process.exit(r.status<500?0:1),()=>process.exit(1))"
CMD ["node", "dist/main"]
