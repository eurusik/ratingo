---
name: ratingo-feature
description: Add or change behavior in the Ratingo API (endpoint, module, table, business rule) in the right order and with the project's architecture. Use for backend features and for full-stack features before the UI part.
---

# A Ratingo API feature

Rules: `.claude/rules/architecture.md`, `api-modules.md`, `api-data.md`, `domain-layer.md`. Reference code is listed in `architecture.md`.

Ready-made skills to open when the step needs them: `nestjs-best-practices` for a module, a provider, a guard or a DTO, `clean-ddd-hexagonal` for a new boundary, `drizzle-best-practices` for a query or a schema file, `supabase-postgres-best-practices` for a table, an index or a slow query, `redis-core` and `redis-connections` for data kept in Redis. Repository rules win (see `CLAUDE.md`).

## Before code

- Read the owning module's `README.md` and its part of `apps/api/src/ARCHITECTURE.md`. Decisions and their reasons are there
- Search for what exists: `modules/shared/*`, `common/utils`, the module's `public/`. Most "new" helpers are already written
- State the rule in one sentence, with what happens for `null`, a repeat and a failure

## Order

1. **Schema.** `src/database/schema/*.ts`, then `npm run db:generate` in `apps/api`. Check the SQL against `migrations.md`. A new column must work while the old code still runs. Decide whether the AI agents may read a new table or column: by default they can (see `migrations.md`)
2. **Domain.** Types, constants and a pure function for the rule, with a spec and a property spec. No Nest, Drizzle or clock
3. **Port.** An interface and a `Symbol` token in `domain/repositories` or `domain/ports`
4. **Infrastructure.** Repository or adapter behind the port: `withDbError`, active policy version, media type with `tmdbId`, stable order. Providers only through `ResilientHttpClient`
5. **Application.** A service that takes and returns domain types and throws `AppException` with an `ErrorCode`
6. **Presentation.** Thin controller, validated request DTO with bounds, response DTO with `@ApiProperty`, the right guard
7. **Wiring.** `<module>.module.ts`; export through `public/index.ts` only what another module needs
8. **Contract.** `npm run contracts:update`; never edit `packages/api-contract` output by hand
9. **UI.** The `ratingo-screen` skill
10. **Docs.** The module README, or `ARCHITECTURE.md` when it crosses modules

Background work goes to a job: skill `ratingo-scheduled-job`.

## Easy to forget

- A new environment variable: a config in `src/config`, `env.schema.ts` and `.env.example`. If self-hosters need it, also `apps/selfhost/src/application/resolve-settings.ts`, `apps/selfhost/src/infrastructure/service-environment.ts` and `apps/cli/src/domain/container-plan.ts`
- A new external provider: skill `ratingo-source-data`, then `npm run system-card:update`
- A new provider, queue or repository that HTTP tests reach: its fake in `test/support/e2e-testing-module.ts`

## Keep it simple

- No interface for something that is not a boundary, no option nobody passes, no generic base class
- One endpoint returns what the screen needs instead of a request per item
- A long operation answers with a queued job, not an open request
- If you add a second way to do something the project already does, stop and use the first one

## Done when

`ratingo-review` has no open findings and `verify` passed, with the endpoint called on the local stack.
