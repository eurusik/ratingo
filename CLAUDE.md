# CLAUDE.md

Ratingo — Ukrainian-language streaming content discovery service. NPM workspaces + Turborepo monorepo. Path-scoped rules live in `.claude/rules/`; design docs are `apps/api/src/ARCHITECTURE.md`, `apps/ai/ARCHITECTURE.md` and `apps/api/src/modules/*/README.md`.

## Key Rules
- Keep domain layer pure: only interfaces, entities, constants — use `CLOCK_PORT` instead of `Date`, constants instead of `process.env`
- Import across modules through `module/public/` barrel exports only
- Use `import type { components } from '@ratingo/api-contract'` for all API types on frontend
- Run `npm run contracts:update` after any DTO or controller change, and `npm run system-card:update` after changing a scheduled job, queue or external provider
- Don't write comments in code or config (no inline, JSDoc, or YAML comments) — make names and structure explain the code instead. Leave existing comments alone unless you're rewriting that code
- Use conventional commits (`feat:`, `fix:`, `refactor:`, `docs:`)
- `apps/web-client` is legacy and will be removed: only fixes that keep `admin.ratingo.top` working. New web work goes to the storefront; never copy patterns from web-client
- The storefront is a PWA that must feel like a native app: no screen opens, blinks or jumps without a transition (`.claude/rules/storefront-motion.md`)
- Never edit generated files by hand: `packages/api-contract/openapi.json`, `packages/api-contract/src/api-types.ts`, Veronica's `system-card.json`

## How to Work
Skills in `.claude/skills` hold the procedures:
- `ratingo-feature`: API endpoint, rule, table or module
- `ratingo-screen`: storefront screen, sheet, tab or wizard step
- `ratingo-scheduled-job`: job, cron or queue
- `ratingo-source-data`: data from TMDB, Trakt, TVMaze and other sources, wrong or missing titles and episodes
- `ratingo-review`: after every code change. Fix what it finds before moving on
- `verify`: prove the change works on the running site, with transitions frame by frame and the iOS Simulator for new screens. Say what was not checked
- `ratingo-release`: release or hotfix. Merging, releasing and publishing need the owner's explicit yes each time

Ready-made skills, copied unchanged and pinned in `skills-lock.json`. Never edit them; update with `npx skills update --project`, then read the diff. One exception: `allowed-tools` is removed from `nestjs-best-practices`, because it lets Claude edit files and run commands without asking; remove it again after an update:
- Storefront: `feature-sliced-design`, `vercel-react-best-practices`, `vercel-composition-patterns`, `vercel-react-view-transitions`, `heroui-react`, `web-design-guidelines`
- Storefront speed, when asked: `next-cache-components-optimizer`, `next-bundle-optimizer`
- API: `nestjs-best-practices`, `clean-ddd-hexagonal`, `drizzle-best-practices`, `supabase-postgres-best-practices`, `redis-core`, `redis-connections`, `bullmq`
- Refactoring anywhere: `clean-code`

They give general advice. The rules of this repository win, above all here:
- No comments in code, also where a skill asks to document a decision there. Write it in the module README
- Slices and modules are imported through their index or `public/`, whatever is said about barrel files. Import from `lucide-react` and `@heroui/react` as usual
- The `widgets` layer stays. New code still goes to the page first
- Screen movement is already built: `ForwardLink`, `BackLink`, `navigate*`, `PageTransition`, `Reveal`. Take from the view transitions skill how the API works and how to debug it, not its setup steps, `transitionTypes` on links, or its advice against `router.back()`
- `partialPrefetching` stays off. Data on the client is TanStack Query, not SWR. No in-memory cache across requests without a bound on its size
- Domain entities are interfaces with pure functions, not classes with base types. No CQRS, event bus or unit of work unless the task needs it
- Errors in the API are only the existing `AppException` family from `common/exceptions` with an `ErrorCode`, or a domain error with a filter in `presentation/filters/`. No new classes on `HttpException`, no Result pattern, no other error or response format
- From `nestjs-best-practices` take how Nest works (modules, provider scopes, request order, DTO validation). Its file layout, templates and samples don't fit here: modules have layers, dependencies are injected by Symbol token, services take domain types instead of DTOs, only `infrastructure/` touches Drizzle and repositories wrap calls in `withDbError()`, an update is one conditional statement
- `PartialType`, `PickType` and `OmitType` come from `@nestjs/swagger`: the ones from `@nestjs/mapped-types` drop the fields from the API contract
- Queues and jobs: `ratingo-scheduled-job` and `.claude/rules/api-data.md` win over `bullmq`. Workers are `@nestjs/bullmq` classes on `WorkerHost`, connections and shutdown are already wired, and queues are watched through `telemetry/`. It is wrong about priority: jobs without one run first. Its fixed `jobId` sample is a trap for repeated work: a kept completed or failed job blocks the same id, so put the run or date in it
- Redis is reached through `ioredis` with the options from `buildRedisConnectionOptions`. Keys that BullMQ owns are never read or changed by hand. Client-side caching from `redis-connections` is not used
- Drizzle here is 0.45 with `postgres.js`: from `drizzle-best-practices` take the "Legacy (v0.45.x)" samples, not v1. A failed query comes wrapped, so its samples with `error.code` never match: use `isUniqueViolation` and the other helpers in `common/utils/pg-error.utils.ts`. Generated migration SQL is edited before merge as `.claude/rules/migrations.md` says, and `drizzle-kit push` is not used. Request DTOs are not derived from tables
- Tables follow the existing schema (uuid keys, Drizzle migrations). Access is limited by roles and queries, not by row-level security
- Interface texts follow Ukrainian typography: «лапки» and sentence case, not curly quotes and Title Case
- npm, not pnpm. Installing a tool or a dependency that a skill asks for needs the owner's yes

## Layout
- `apps/api/` — NestJS + Fastify + Drizzle ORM + PostgreSQL + BullMQ
- `apps/web-client/` — Next.js 16 + React 19 + TanStack Query v5 (legacy: admin only, to be removed)
- `apps/storefront/` — the public site: Next.js 16, FSD v2.1; rules in `.claude/rules/storefront.md`
- `apps/pg-backup/` — daily `pg_dump` of prod to the Railway bucket
- `apps/selfhost/` — launcher and Dockerfile of the all-in-one self-host image (Postgres, Redis, API and storefront in one container, first-run setup page); see its README
- `apps/selfhost-setup/` — that setup page: a small Vite + React + HeroUI app built to static files
- `apps/cli/` — the `ratingo` command for people who run that image at home (start, update, backup, restore), compiled with Bun into one program per platform; see its README
- `apps/ai/veronica/`, `apps/ai/happy/`, `apps/ai/dume/` — AI agents (daily ops digest, PR reviewer, code investigator); they import only `@ratingo/ai-core`, `@ratingo/ai-ops-tools` and `@ratingo/node-telemetry`, never each other; see `apps/ai/ARCHITECTURE.md`
- `packages/ai-core/` — agent platform: model ports, tools, agent loop, budgets, runs
- `packages/ai-ops-tools/` — the read-only `logs_search`, `job_failures` and `metrics_query` tools, shared by Veronica and DUM-E; Veronica's tool definitions and outputs are pinned by `ops-tools.golden.spec.ts`
- `packages/node-telemetry/` — OpenTelemetry conventions shared by the API and the storefront; renaming a metric or label breaks the Grafana dashboards and alerts
- `packages/web-core/`, `packages/ui/` — framework-agnostic code shared by the web apps
- `packages/api-contract/` — OpenAPI types (auto-generated)

## Branches & Deploy
- Open PRs against `development` (not `main`); promote with a release PR `development` → `main`; hotfixes go to `main`, then back-merge into `development`
- `development` deploys to Railway dev, `main` to Railway production. `ratingo.top` is served by the storefront, `admin.ratingo.top` by `web-client`
- CI (`.github/workflows/ci.yml`) only validates; on PRs only jobs whose paths changed run, and `ci` is the single required check. Read `ci.yml` for the job list
- The product version lives only in git tags and GitHub Releases (`v2.1.0`, title `v2.1: що нового`): major for a redesign, minor for new features, patch for fixes only. Workspace packages aren't published, so keep them `"private": true` at `"version": "0.0.0"` and don't bump them; runtime builds identify themselves by commit SHA (`toServiceVersion`)

## Commands
```bash
docker-compose up postgres-v2 redis   # PostgreSQL (5434, db ratingo_v2) + Redis (6379)
npm run dev:api                       # Backend (3001)
npm run dev:client                    # web-client (3002)
npm run dev:storefront                # storefront (3003)

npm run lint:api | lint:client | lint:storefront
npm run test:api | test:client | test:storefront
npm run test:e2e --workspace=api      # in-memory fakes, no Postgres/Redis
npm run lint:dead-code --workspace=<api|web-client>
npm run lint:fsd --workspace=storefront
BASE_URL=http://localhost:3002 npm run test:smoke   # read-only Playwright smoke suite
npm run lint:migrations --workspace=api
npm run contracts:update              # after DTO/controller changes
npm run system-card:update            # after changing scheduled jobs, queues or providers (Veronica's system card)

npm test -- path/to/file.spec.ts      # single test, from the workspace
npm run db:generate | db:migrate      # from apps/api/
```

## Constitution
- Map providers through the provider module: `ProviderMappingService.resolve/resolveMany`, `NormalizationService` from `provider/public`, the `provider_mappings` table
- Load country/language lists from PolicyConfig in DB
- Log every failure with a reason
- Use constants from `catalog-policy/domain/constants/` for all evaluation reasons, and attach an `EvaluationReason` to every policy decision
- Classify content with `classifyContent()` from `catalog-policy/domain/classification.service.ts`
- Write property-based tests (fast-check) for domain logic
- Document new entities in the owning module's README (or `apps/api/src/ARCHITECTURE.md` for cross-module ones) before merge

## Context Preservation
When compacting, preserve: list of modified files, test commands, and queue/job definitions (`modules/shared/contracts/queues.ts`, `ingestion-jobs.ts`, or the owning module's constants).
