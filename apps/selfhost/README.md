# selfhost

The all-in-one Ratingo image for people who run it at home or on a small server (#549). One container holds Postgres 18, Redis, the API (role `all`, so the worker runs inside it) and the storefront. This app is the launcher that starts them; the setup page it shows is `apps/selfhost-setup`.

```
docker build -f apps/selfhost/Dockerfile -t ratingo .
docker run -d --name ratingo -p 8080:8080 -v ratingo:/data --stop-timeout 60 ratingo
docker logs ratingo   # the setup code
```

## Published image

`.github/workflows/selfhost-image.yml` publishes `ghcr.io/eurusik/ratingo` for `linux/amd64` and `linux/arm64` every time a GitHub release is published. Each architecture is built on its own runner, started with a dummy TMDB key and stopped, and only then pushed.

| Release                    | Tags                          |
| -------------------------- | ----------------------------- |
| `v2.3.0`                   | `2.3.0`, `2.3`, `2`, `latest` |
| a pre-release `v2.3.0`     | `2.3.0` only                  |
| manual run of the workflow | `edge`                        |

The per-architecture tags (`2.3.0-amd64`, `2.3.0-arm64`) are what the multi-architecture tags point to. To update an install: `docker pull`, remove the container, run it again with the same `/data` volume.

## First run

With no settings in `/data`, the launcher logs a one-time setup code (`setup.code_issued`) and serves the setup page on port 8080. The page asks for the code, a TMDB key (checked against TMDB), an optional Trakt client id and OMDb key, and the site address. The launcher then writes `/data/settings.json` (mode 0600) with generated secrets and starts the stack. After 30 wrong codes it stops accepting them until the container restarts.

The setup code is written to the log on purpose: reading the container log is the proof that you own the install. It is useless after setup.

Settings can also come from the environment, which skips the page: `TMDB_API_KEY`, optional `TRAKT_CLIENT_ID`, `OMDB_API_KEY` and `SITE_URL`. A value set in the environment replaces the stored one on every start; values that are not set stay as stored. Secrets are generated once and kept.

## The launcher page

Until the site starts, the launcher answers on port 8080 itself:

| Route                 | Answer                                                                            |
| --------------------- | --------------------------------------------------------------------------------- |
| `GET /setup/status`   | `{ "phase": "setup" \| "starting" }`                                              |
| `POST /setup/check`   | the code alone, or the code and the TMDB key: the page checks each step as you go |
| `POST /setup`         | the whole form; `{ ok: true }` or `{ ok: false, problem }`                        |
| `GET /setup-assets/*` | the built setup page files                                                        |
| `GET /api/*`          | 503                                                                               |
| any other `GET`       | the setup page                                                                    |

So a restart shows «Запускаю Ratingo» instead of a connection error. The page polls `/setup/status`; a 404 means the real site has taken the port, and the page opens it.

## Start order

1. Write the site address into the prebuilt storefront. It is built with the placeholder `https://ratingo-site-url.invalid`; the image keeps an untouched copy of every file that contains it in `/app/site-originals`, and each start rewrites those files from the copies, so changing `SITE_URL` later is safe.
2. Postgres: on the first run `initdb` into `/data/postgres.initializing`, renamed to `/data/postgres` when it finishes, so a stop in the middle leaves nothing half-made. Then start on 127.0.0.1 and create the `ratingo` database. The cluster uses the builtin `C.UTF-8` locale, which keeps `ILIKE` case-insensitive for Cyrillic.
3. Redis on 127.0.0.1 with AOF and `noeviction`, data in `/data/redis`.
4. `drizzle-kit migrate`.
5. API on 127.0.0.1:3001 (`API_LISTEN_HOST`), wait for `/api/health`.
6. The launcher page closes and the storefront takes 0.0.0.0:8080; `stack.ready` is logged once the site answers there. It forwards `/api/*` to the API (`API_PROXY_ORIGIN` at build time); its own `/api/browse` and `/api/revalidate` routes still answer first.

Every service restarts with backoff (1 s doubling to 60 s, reset after 5 minutes of running); five failures in a row are logged as `process.crash_looping`. `SIGTERM` stops the site and the API first, then Redis and Postgres; a stop during startup also ends the step that is running.

When the container starts as root, `/data` is handed to uid 1000 (`node`, override with `RATINGO_UID`/`RATINGO_GID`) and every service runs as that user.

## Limits

- Plain HTTP on a home network works, including email sign-in. Google sign-in needs HTTPS, and the setup code and keys travel unencrypted, so do the setup on your own network.
- The site doesn't ask search engines to index it (`robots.txt` disallows everything) and sends no analytics.
- The admin app is not in the image; the catalog uses the default policy.
- Keep `/data/settings.json` together with `/data/postgres`: the database password lives in it, so a database without its settings file cannot be opened by a fresh setup.
- `RATINGO_DATA_DIR` and `RATINGO_APP_DIR` move the data and app folders (used by tests); `RATINGO_UID`/`RATINGO_GID` other than 1000 also need the site folder re-owned, so prefer the default.
- Back up `/data`. If `/data/postgres` was made by another Postgres major version, the launcher refuses to start and says so: dump with the old image and restore into a fresh `/data`.
- Give the container time to stop (`--stop-timeout 60`) and cap its logs (`--log-opt max-size=10m --log-opt max-file=3`).
