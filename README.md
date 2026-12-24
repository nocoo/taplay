<div align="center">

# Taplay

**Instant web games portal at [taplay.app](https://taplay.app)**

</div>

## Monorepo Layout

- `apps/web` — Main game portal web app (Vite 8 + React 19 + Cloudflare Workers via `cf`)
- `packages/shared` — Shared game catalog metadata and utilities
- `games/` — Future standalone web game packages

## Quick Start

```bash
bun install
git config core.hooksPath .githooks
bun run dev
```

## Quality & Deployment

```bash
bun run check          # format, lint, cf:typegen + typecheck
bun run test:coverage  # unit tests with LCOV coverage
bun run build          # Cloudflare Build Output v1
bun run deploy:check   # cf deploy --prebuilt --dry-run
```

Pushes to `main` automatically run `Quality Slots` (`S1`–`Z1`) and deploy to `taplay.app` via `nocoo/base-ci` (`D1`–`D5`).
