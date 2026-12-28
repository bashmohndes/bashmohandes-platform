# باشمهندس التعليمية — صورة Docker للاستضافة الخارجية
FROM oven/bun:1 AS build
WORKDIR /app
COPY package.json bun.lock ./
RUN bun install --frozen-lockfile
COPY . .
RUN bun run build

FROM oven/bun:1
WORKDIR /app
ENV NODE_ENV=production
ENV PORT=3000
ENV DATA_DIR=/app/data
COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/package.json ./package.json
COPY --from=build /app/tsconfig.json ./tsconfig.json
COPY --from=build /app/client/dist ./client/dist
COPY --from=build /app/client/src/assets ./client/src/assets
COPY --from=build /app/server ./server
COPY --from=build /app/runtime ./runtime
COPY --from=build /app/drizzle ./drizzle
# لا تعليمة VOLUME هنا: Railway يرفضها في التحقق من Dockerfile.
# البيانات الدائمة تُركَّب من الخارج على /app/data:
# Railway Volume أو volume في docker-compose.
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s --retries=3 \
  CMD bun -e "fetch('http://127.0.0.1:'+(process.env.PORT||3000)+'/healthz').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
CMD ["bun", "run", "runtime/server.ts"]
