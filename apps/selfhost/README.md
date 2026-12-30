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

The per-architecture tags (`2.3.0-amd64`, `2.3.0-arm64`) are what the multi-architecture tags point to.

## Updating

The `ratingo` command (`apps/cli`) is the way meant for people: `ratingo update` pulls the image and replaces the container, keeping its port, data and settings, and `ratingo backup` / `ratingo restore <file>` wrap the commands described under Backups. What follows is what it does underneath, for those who drive Docker themselves.

`compose.yaml` in this folder runs the published image with the same container name, port and `ratingo` volume as the `docker run` command, plus a restart policy, a 60 second stop timeout and capped logs. With it an update is one command:

```
docker compose up -d --pull always
```

An install started with `docker run` moves to it by removing the container (`docker rm -f ratingo`, the volume stays) and running `docker compose up -d` next to the file. Without compose: `docker pull`, remove the container, run it again with the same `/data` volume.

When the new image brings database migrations, the launcher saves the database first (see Backups). If that backup cannot be written, the start stops before the migrations and logs `backup.failed` with what to do, so the data is never migrated without a copy; `RATINGO_UPDATE_BACKUP=off` skips that backup for as long as it is set, for when there is no other way.

## First run

With no settings in `/data`, the launcher logs a one-time setup code (`setup.code_issued`) and serves the setup page on port 8080. The page asks for the code, a TMDB key (checked against TMDB), an optional Trakt client id and OMDb key, and the site address. The launcher then writes `/data/settings.json` (mode 0600) with generated secrets and starts the stack. After 30 wrong codes it stops accepting them until the container restarts.

The setup code is written to the log on purpose: reading the container log is the proof that you own the install. It is useless after setup.

Settings can also come from the environment, which skips the page: `TMDB_API_KEY`, optional `TRAKT_CLIENT_ID`, `OMDB_API_KEY`, `MDBLIST_API_KEY` and `SITE_URL`. A value set in the environment replaces the stored one on every start; values that are not set stay as stored. Secrets are generated once and kept.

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
4. A restore, if one was asked for, then a backup if the image has migrations the database has not seen (see Backups).
5. `drizzle-kit migrate`.
6. API on 127.0.0.1:3001 (`API_LISTEN_HOST`), wait for `/api/health`.
7. The launcher page closes and the storefront takes 0.0.0.0:8080; `stack.ready` is logged once the site answers there. It forwards `/api/*` to the API (`API_PROXY_ORIGIN` at build time); its own `/api/browse` and `/api/revalidate` routes still answer first.

Every service restarts with backoff (1 s doubling to 60 s, reset after 5 minutes of running); five failures in a row are logged as `process.crash_looping`. `SIGTERM` stops the site and the API first, then Redis and Postgres; a stop during startup also ends the step that is running.

When the container starts as root, `/data` is handed to uid 1000 (`node`, override with `RATINGO_UID`/`RATINGO_GID`) and every service runs as that user.

## Backups

A backup is one file: a `pg_dump` of the database in custom format, in `/data/backups`, readable only by the service user. When posters or backdrops were uploaded, `ratingo backup` makes a tar archive of that dump (`database.dump`) and the pictures (`uploads/`), still named `.dump`, because this is the file people take to another machine. The other backups hold only the database: the pictures lie in `/data/uploads` on the same disk, and a published one is never deleted. It holds accounts, libraries, progress and ratings, and no API keys: those stay in `/data/settings.json`. The cached TMDB documents (`entity_docs`: person biographies and filmographies) are left out, only their table is kept, so a restored install starts with an empty cache and fills it again as people open pages (each first view asks TMDB once) and at the daily check of followed people.

| File                                      | Made                                                         | Kept   |
| ----------------------------------------- | ------------------------------------------------------------ | ------ |
| `ratingo-nightly-20261201-030405.dump`    | once the newest backup is a day old, checked every hour      | last 7 |
| `ratingo-before-update-<time>.dump`       | at start, when the image has migrations the database lacks   | last 3 |
| `ratingo-before-restore-<time>.dump`      | at start, right before a requested restore replaces the data | last 2 |
| `ratingo-manual-<time>.dump`              | by `ratingo backup`, with the uploaded pictures              | all    |
| any other `*.dump` copied into the folder | by you                                                       | all    |

Times in the names are UTC. `RATINGO_NIGHTLY_BACKUPS` sets how many nightly files to keep; `0` turns the nightly backup off. A failed nightly backup is logged as `backup.failed` and tried again within the hour (`backup.still_failing` while it keeps failing). Older files are removed only after a new one is written, and never the file a pending restore points at.

The image has a `ratingo` command:

```
docker exec ratingo ratingo backup            # save the database and pictures now
docker exec ratingo ratingo backups           # list what is saved
docker exec ratingo ratingo restore <name>    # bring one back on the next start
docker restart ratingo
```

`restore` checks that Postgres can read the file and writes its name to `/data/restore-request`; nothing changes until the restart. On that start the launcher:

1. saves the current data as a `before-restore` file;
2. unpacks the pictures, if the backup has any, and moves them into `/data/uploads`. Pictures that are already there and not in the backup stay;
3. restores the backup into a separate database, `ratingo_restoring`;
4. only when that finished, renames the live database to `ratingo_replaced`, the restored one to `ratingo`, and drops the old one.

A file that fails to restore leaves the data as it was: `restore.failed` is logged and the request is dropped. `ratingo backup` waits for the API, so it cannot run in the middle of a restore. A stop in the middle keeps the request, so the next start does it again. If the stop lands between the two renames, the next start finds no `ratingo` database and puts `ratingo_replaced` back before anything else (`restore.interrupted_swap_undone`).

Migrations run after a restore, so a backup from an older version is brought up to date. A backup from a newer version than the image is not supported, and a copied-in dump has to come from Postgres 18 (`pg_dump --format=custom`).

To move an install: `docker cp ratingo:/data/backups/<name> .` on the old machine; on the new one finish the setup page, `docker cp <name> ratingo:/data/backups/`, `ratingo restore <name>`, restart. Take the file of `ratingo backup`: a nightly one comes without the uploaded pictures. Sign-ins made on the old machine end, because each install has its own secrets.

Redis holds only queues and caches and is not backed up.

## Limits

- Plain HTTP on a home network works, including email sign-in. Google sign-in needs HTTPS, and the setup code and keys travel unencrypted, so do the setup on your own network.
- The site doesn't ask search engines to index it (`robots.txt` disallows everything) and sends no analytics.
- The admin app is not in the image; the catalog uses the default policy.
- Keep `/data/settings.json` together with `/data/postgres`: the database password lives in it, so a database without its settings file cannot be opened by a fresh setup.
- `RATINGO_DATA_DIR` and `RATINGO_APP_DIR` move the data and app folders (used by tests); `RATINGO_UID`/`RATINGO_GID` other than 1000 also need the site folder re-owned, so prefer the default.
- If `/data/postgres` was made by another Postgres major version, the launcher refuses to start and says so: dump with the old image and restore into a fresh `/data`.
- With `docker run`, give the container time to stop (`--stop-timeout 60`) and cap its logs (`--log-opt max-size=10m --log-opt max-file=3`); `compose.yaml` already does both.
- Backups live on the same volume as the database. They protect against a bad update or a mistake, not against losing the disk: copy them elsewhere for that.
