# loadtest

k6 load test for the public site: the storefront pages and the search API. It answers three questions: how much traffic one storefront replica takes, what breaks first, and what a given traffic level costs on Railway.

- `k6/browse.js`: one script, five profiles (`smoke`, `average`, `breakpoint`, `spike`, `soak`). Load is an arrival rate (page views per second), not a fixed number of virtual users, so a slow server does not lower the load it is measured under.
- `tmdb-stub/`: a fake TMDB for the test environment. Search and interactive person syncs call TMDB on the request path; the stub answers `/search/multi` and `/person/{id}` after `STUB_DELAY_MS` (default 150 ms) and returns 404 for everything else. `GET /__stats` shows how many calls reached it.

## Never against production

A breakpoint run is meant to break the target. Production also shares its TMDB/Trakt/MDBList keys with dev, and the workspace hard usage limit takes every service offline, production included, when it is reached. Run it only on the test bench below.

## Test bench

A separate Railway project, `ratingo-loadtest` (environment `loadtest`), kept between runs and parked when idle. Services:

| Service    | Source                                               | Settings                                                                                                                                                                                                                                                    |
| ---------- | ---------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Postgres   | Railway Postgres 18, 1.5 GB / 8 vCPU like production | a restored copy of the production database; no TCP proxy and no backup schedule while parked                                                                                                                                                                |
| Redis      | Railway Redis                                        | empty                                                                                                                                                                                                                                                       |
| api        | repo `main`, `/apps/api/Dockerfile`                  | `APP_ROLE=api`, `PORT=8080`, `TMDB_API_URL=http://tmdb-stub.railway.internal:8080/3`, `TMDB_API_KEY=loadtest-stub-key`, `THROTTLE_LIMIT=1000000`, its own secrets, the production `PEOPLE_*` flags, no OTLP, no MDBList/Trakt/OMDb keys, no OAuth providers |
| storefront | repo `main`, `/apps/storefront/Dockerfile`           | `API_INTERNAL_URL=http://api.railway.internal:8080`, the api's `INTERNAL_API_SECRET`, `APP_ENV=production`                                                                                                                                                  |
| tmdb-stub  | `infra/loadtest/tmdb-stub`                           | `PORT=8080`                                                                                                                                                                                                                                                 |
| k6         | `infra/loadtest/k6`, restart policy never            | variables below                                                                                                                                                                                                                                             |

No service has a public domain: k6 reaches storefront and api over the private network, and a public copy of the site would hold real user data and could be indexed. Watch patterns point at a file that does not exist, so releases to `main` do not wake the bench.

### A run

1. Bring the code up to date: redeploy api, storefront and tmdb-stub with "deploy latest commit". Postgres and Redis start with them.
2. Refresh the data when it matters for the question: add a TCP proxy to Postgres, `pg_dump -Fc` production over `railway ssh` into a file, `pg_restore --no-owner --no-privileges --clean` into the bench, remove the TCP proxy and delete the local dump.
3. Check that api resolves only `*.railway.internal` hosts (`dns{service=api}` in RailQL) and that `/__stats` on the stub grows during a smoke run.
4. Set the k6 variables; setting them redeploys k6, which runs once and stops. Read the summary in the k6 logs.
5. Park the bench: `railway down` for every service. Volumes and settings stay.

## k6 variables

| Variable                                | Meaning                                                                                                      | Default                    |
| --------------------------------------- | ------------------------------------------------------------------------------------------------------------ | -------------------------- |
| `SITE_URL`                              | storefront origin; the private URL keeps traffic off public egress, use the public one if it does not answer | required                   |
| `API_URL`                               | api origin; used for setup and search                                                                        | required                   |
| `PROFILE`                               | `smoke`, `average`, `breakpoint`, `spike`, `soak`                                                            | `smoke`                    |
| `RATE`                                  | page views per second for `average`, `spike`, `soak`                                                         | `1`                        |
| `DURATION`                              | overrides the profile duration                                                                               | per profile                |
| `STEPS` / `STEP_HOLD`                   | breakpoint rates and hold per step                                                                           | `5,10,20,40,80,160` / `3m` |
| `P95_LIMIT_MS`                          | abort when p95 stays above it for 30 s                                                                       | `1500`                     |
| `MIX`                                   | `default` or `longtail` (people-heavy, soak default)                                                         | per profile                |
| `TITLE_SAMPLE` / `PEOPLE_SOURCE_TITLES` | titles drawn from the sitemap / titles whose cast becomes the people list                                    | `300` / `60`               |
| `USER_AGENT`                            | browser UA by default, so the storefront treats the test as a human                                          | Chrome on macOS            |
| `MAX_VUS`                               | cap on concurrent virtual users                                                                              | `400`                      |

Every run aborts on its own when more than 1% of requests fail or p95 goes over `P95_LIMIT_MS`.

Page mix per view (`default`): home 8, browse 5, calendar 3, title 32, cast 10, person 30, search 12. It follows what reaches the origin today: mostly title, cast and person pages. Static assets and images are left out: Cloudflare serves them, and `img.ratingo.top` is a Worker.

Local check without Railway:

```bash
docker run --rm -v "$PWD/infra/loadtest/k6":/s -e PROFILE=smoke -e DURATION=20s -e SITE_URL=http://host.docker.internal:3000 -e API_URL=http://host.docker.internal:3001 grafana/k6:0.57.0 run /s/browse.js
```

## Sequence

1. `smoke`: 1 view/s for 2 min. Expect 0 failures and stub calls only.
2. `average`: `RATE` = today's production peak at the origin (about 1 view/s for humans plus crawlers), 10 min.
3. `breakpoint`: 5 → 160 views/s, 3 min per step. The step where it aborts, or where a service sits at its CPU ceiling for a minute, is the capacity of one replica.
4. `spike`: `RATE` = 70% of the breakpoint, 10 s ramp, 3 min hold, then 3 min at 1 view/s to check recovery.
5. `soak`: `RATE` = 50% of the breakpoint, 45 min, `longtail` mix. Watch storefront memory: if it climbs without levelling off, crawlers will do the same in production.

Between runs let the services settle for a few minutes.

## What to record per step

From the k6 summary: achieved vs target rate, p50/p95/p99 per page, failure rate. From RailQL in the test environment, per service:

```text
metric railway.cpu.time | sum by service | rate
metric railway.memory.usage | sum by service
metric railway.network.private.tx | sum by service | rate
```

Postgres connections: `select count(*) from pg_stat_activity` during the step.

## From measurements to dollars

Fit `cpu = idle + k × rate` per service from the `average` and `breakpoint` steps; take memory from the soak plateau. Monthly cost at an average rate `r`:

```text
sum over services (cpu(r) × $20 + memory GB × $10) + egress GB × $0.05
```

Use the daily average, not the peak (a daily curve averages about 25–35% of its peak). Egress per page view is about 35 KB of compressed HTML (production, 2026-12-18), and at a Cloudflare HTML hit ratio of about 16% almost every view reaches the origin.

## Cost

Running, the bench costs a few cents an hour plus the load itself: the full sequence on 2026-12-18 cost well under $1. Parked, it costs only volume storage. Keep the workspace hard limit as it is and raise only the email alert if needed.

Results of past runs are in [RESULTS.md](RESULTS.md).
