---
name: ratingo-review
description: Review changed Ratingo code (API, storefront, AI agents, packages, migrations) against the repository's rules and its history of real bugs. Use after every code change, before a commit or PR, and when asked for a code review.
---

# Ratingo code review

Review the diff, prove each finding, fix what is proven, then check again. This skill replaces generic guides: where they disagree with the repository (entity classes, Nest `HttpException` in services, line limits), the repository wins.

## 1. Collect

- `git diff --stat origin/development...HEAD` plus `git status --short` for uncommitted files. Review every changed file, tests and configs included
- Read each changed file in full, its callers, and the test next to it
- Read every `.claude/rules/*.md` whose `paths:` match. Files changed through the shell don't load their rules on their own

## 2. Look for real bugs first

`apps/ai/happy/agent/checks/**` is the catalog of bugs this project has already had. Open each check whose `paths` match a changed file and whose `triggers` match the diff, and follow its "Report only when" and "Do not report". They cover dates and air times, races, upserts from partial data, query scoping, provider calls, BullMQ jobs, DTO input, migrations, SSR memory and cache coherence.

The catalog covers mostly server code. For `apps/storefront` also go through [storefront-bugs.md](references/storefront-bugs.md).

Then ask of the change itself:
- What happens with `null`, empty, repeated, parallel and failed input?
- Who else reads the changed value, key, column or payload?
- Can the old and the new version run together during a deploy?
- Can one user see or change another user's data?

## 3. Then the structure

| Don't | Do |
| --- | --- |
| Import another module's internals | Its `public/` barrel |
| Drizzle, Nest or `new Date()` in `domain/` | Port, constant, `CLOCK_PORT` |
| Entity classes, services returning DTOs | Interfaces; the controller maps to a DTO |
| `throw new Error`, `BadRequestException` in a service | `AppException` family with an `ErrorCode` |
| Read, decide, then write | One conditional statement, or a transaction with a lock |
| `0`, `[]` or a default for "the provider failed" | `null`, and keep the stored value |
| A log line per item | Counters and one summary line |
| API types written by hand | `components['schemas'][…]` from `@ratingo/api-contract` |
| `next/link`, bare `router.push` to another screen | `ForwardLink`, `BackLink`, `InPlaceLink`, `navigate*` |
| A private table or column left readable to the AI role | Closed in the same migration (`migrations.md`) |
| Content that replaces a skeleton with a cut or a jump | A matching skeleton and `Reveal` |
| New work in `apps/web-client` | The storefront; web-client is legacy |
| A comment that explains code | A better name |
| An abstraction with one user, dead options, copied helpers | The simplest code; search for an existing helper first |

Ready-made checklists for the changed part: `vercel-react-best-practices` and `web-design-guidelines` for storefront code, `nestjs-best-practices` for modules, providers and DTOs, `drizzle-best-practices` for repositories, `supabase-postgres-best-practices` for SQL and schema, `redis-core` and `redis-connections` for Redis code, `clean-code` when the change is hard to read. Read the rules that match the diff, not all of them, and pass each finding through the gate below. The exceptions are in `CLAUDE.md`.

For new code compare with the reference code listed in `.claude/rules/architecture.md`.

## 4. Report gate

Keep a finding only if you can name the input or state, the wrong result and who is harmed, and you tried to disprove it by reading the callers and tests. One cause is one finding. No style advice that the rules or lint don't state.

## 5. Finish

- Fix the proven findings, add a test for each bug, and review the fix as well
- Run the `verify` skill
- Report: what was wrong and is fixed, what is left and why, what was not checked. "No findings" is a valid result
