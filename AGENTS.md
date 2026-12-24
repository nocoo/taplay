# Taplay Repository Guide

## Architecture
- Bun workspace monorepo (`apps/*`, `packages/*`, `games/*`).
- `apps/web` (`@taplay/web`): Vite 8 + React 19 + `@cloudflare/vite-plugin` + Cloudflare Worker (`cf@1.1.0`, Build Output v1) serving `taplay.app` and `/api/live`.
- `packages/shared` (`@taplay/shared`): Shared game catalog types and pure helpers consumed by `apps/web` and future `games/*` packages.
- `games/<id>` (`@taplay/<id>`): One workspace package per game; layered `sim` (deterministic, DOM-free) -> `view/tN` + `audio/tN` (fidelity tiers) -> `shell`; exposes `mount(el, opts)`.

## Docs
- `docs/research/`, `docs/playbook/`, `docs/design/`, files named `NNNN-slug.md`.
- Game pipeline and no-regression contracts (T0 lo-fi -> T3, golden replays, bot playtests, perf budgets): `docs/playbook/0001-game-production-pipeline.md`.
- Read the game's `docs/design/NNNN-<id>.md` before touching `games/<id>`; sim behavior changes must update the design doc and re-baseline replays in the same commit.

## Game Package Pitfalls
- `games/homebound` turns off `noUncheckedIndexedAccess` for its SoA typed-array code; the portal type-checks it only through `src/public-api.d.ts` (`types` export condition), kept in sync by `test/public-api.test.ts`.
- `tsconfig.sim.json` type-checks `src/sim` + `src/content` without DOM libs; layering, host-API bans and hot-path allocation are enforced by `test/architecture.test.ts` and `test/zero-alloc.test.ts`.
- Sim uses deterministic Cody-Waite trig (`detSin`/`detCos` in `src/sim/math.ts`) so golden replay hashes match across platforms and JS engines; replay JSON is excluded from `bun fmt`.

## Local Development & Verification
- Enable repo hooks once after cloning: `git config core.hooksPath .githooks`
- Dev server: `bun run dev`
- Static & type checks: `bun run check` (`bun fmt --check --no-script`, `bun lint --no-script --max-warnings=0`, `bun run typecheck`)
- Unit tests + coverage: `bun run test:coverage`
- Build (Build Output v1): `bun run build`
- Sim perf budget (worst-case step p99, retained-object growth): `bun run bench:sim`; game chunk size: `bun run bench:size`
- Re-record golden replays (only with a documented sim change): `bun --cwd games/homebound replays:record`
- Deploy dry-run: `bun run deploy:check`
- Production health check: `bun run verify:production`

## Quality Slots & CI/CD
- Single entry `.github/workflows/pipeline.yml` -> `.github/workflows/quality-slots.yml` + `nocoo/base-ci/.github/workflows/deploy-worker.yml` (`v2026.29`).
- Required slots: `S1: Types`, `S2: Lint`, `S3: Workflow`, `G1: Secrets`, `G2: Dependencies`, `B1: Build`, `L1: Unit`, `P1: Package`, `Z1: Gate`.
- Skipped (`na`) slots: `L2: Runtime`, `L3: Integration`, `L4: E2E` (to be enabled as bindings and playable games are added).
- `main` pushes auto-deploy to Cloudflare Workers (`environment: production`, requires `CLOUDFLARE_API_TOKEN` secret and `CLOUDFLARE_ACCOUNT_ID` variable).
