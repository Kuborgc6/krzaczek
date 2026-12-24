FROM node:22.24-alpine AS budowa
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
RUN npm run build && npm prune --omit=dev

FROM node:22.24-alpine
WORKDIR /app
ARG WERSJA=dev
ENV NODE_ENV=production WERSJA=$WERSJA
# Zespół i AUD nie są tajne, widać je w adresie logowania. Compose może je nadpisać.
ENV CF_ACCESS_TEAM=solitary-poetry-2d8c \
    CF_ACCESS_AUD=e7ac0effe0e60af7a74668f7dcc1efcf535ec04d3d4d630d6c8c4277252848cf
COPY --from=budowa /app/node_modules ./node_modules
COPY --from=budowa /app/dist ./dist
COPY package.json ./
COPY src/serwer ./src/serwer
COPY src/wspolne ./src/wspolne
VOLUME /data
EXPOSE 80
HEALTHCHECK --interval=30s --timeout=5s --start-period=10s CMD wget -qO- http://127.0.0.1/zdrowie || exit 1
CMD ["node", "src/serwer/start.ts"]
