---
name: ratingo-scheduled-job
description: Add, change or remove a BullMQ job, schedule or queue in the Ratingo API without missing a registration point. Use whenever work touches cron patterns, workers, queues or pipelines.
---

# A background job

`bullmq` explains BullMQ itself. This file and `CLAUDE.md` win where they differ.

Reference: `ReleaseSignalsPipeline` (scheduled ingestion job) and `PushDeliveryWorker` (own queue in a module).

## Design

- Idempotent: a retry or a second run changes nothing and sends nothing twice. Claim the work in the database before the outside effect
- Bounded: a page size, a run budget, and a cursor or a "checked at" column to continue from
- `jobId` has the media type and no `:`. Payload typed with `satisfies`
- A failed provider throws or skips; it never writes an empty value
- One summary line with counters, time from `CLOCK_PORT`
- Pick a free time: look at the other patterns and avoid the full hour. Ingestion crons are in UTC

## Where a scheduled ingestion job is registered

All under `apps/api/src/` unless stated:

1. `modules/shared/contracts/ingestion-jobs.ts`: job name
2. `config/scheduler.config.ts`, `INGESTION_SCHEDULED_JOBS`: pattern, `scheduled-…` id, short description, `requiredEnv` or `isOptIn`. Update its spec
3. `modules/ingestion/application/pipelines/<name>.pipeline.ts` with a spec
4. `modules/ingestion/application/workers/sync.worker.ts`: the case, with a spec. Items sent to the backfill queue are handled in `backfill.worker.ts`
5. `modules/ingestion/ingestion.module.ts`: provider
6. `ARCHITECTURE.md`: job table

A scheduled job in another module exports its scheduler id, pattern and description through `public/` and is listed in `telemetry/scheduled-jobs.catalog.ts`.

## A new queue also needs

- The name in `modules/shared/contracts/queues.ts` or the module's constants, with attempts, backoff, `removeOnComplete` and `removeOnFail`
- `telemetry/monitored-queues.catalog.ts`, `telemetry/queue-metrics.module.ts`, `telemetry/queue-metrics.service.ts` and its spec
- `offline-redis.ts`
- A fake in `apps/api/test/support/e2e-testing-module.ts` when HTTP tests load the module
- The queue table in `ARCHITECTURE.md`

Use a new queue only when a slow or failing job would hold up others.

## Finish

1. `npm run system-card:update` and commit `system-card.json`. Veronica's card has a size limit, so descriptions stay under about ten words
2. `npm test --workspace=@ratingo/ai-veronica` and `npm test --workspace=@ratingo/ai-ops-tools`: the card size (`SYSTEM_CARD_MAX_CHARS`) and the metrics output (`METRICS_OUTPUT_CAP`) are checked there. Shorten the description before you raise a limit
3. `npm test --workspace=api -- scheduler telemetry` and the job's own specs
4. In the PR name the schedule, the load on providers, the new environment variables and how to run the job by hand
