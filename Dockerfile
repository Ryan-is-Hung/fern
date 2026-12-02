FROM node:22-alpine

ENV NODE_ENV=production
WORKDIR /app

# Build tools for any native modules, then pnpm (the repo uses pnpm-lock.yaml)
RUN apk add --no-cache python3 make g++ && corepack enable

COPY package.json pnpm-lock.yaml ./
RUN pnpm install --prod --frozen-lockfile

COPY . .

ENV PORT=8080
EXPOSE 8080
CMD ["node", "src/index.js"]
