# Entity documents: TMDB display data as one document per entity (ADR-003)

Status: accepted 2026-12-17. Users: person pages (`people` module) and title stills (`movie_stills` and `show_stills`, `catalog` and `fixes` modules; a movie and a show can share a TMDB number, so each has its kind). Title cast and crew are the next candidate (see "Later").

## Context

On 2026-12-16 a scraper opened about 50 000 person pages. Every first view of a person wrote the person's whole TMDB filmography into `person_credits`, one row per title with four indexes. The table grew from 362 000 to 1.35 million rows, 636 MB of a 1.8 GB database. Railway bills Postgres memory, page cache included, at $10 per GB, so rows nobody reads again still cost money every month. PR #749 stopped bots from triggering syncs and capped syncs per client address; it did not change what one sync stores.

Measured on prod on 2026-12-17 (read-only):

- 54 448 people have credits; only 35 people are followed (2 284 rows).
- One person's filmography as gzip-compressed JSON: p50 1.2 KB, p99 14 KB, max 69 KB. All 54 448 as documents ≈ 134 MB, about a fifth of the rows and their indexes.

Almost all of that data is a cache of TMDB: we show it, we never join it to user data except for the people a user follows and for "seen N of M".

## Decision

### Two classes of data

| Class                     | Examples                                                                         | Where it lives                           |
| ------------------------- | -------------------------------------------------------------------------------- | ---------------------------------------- |
| Ours                      | follows, user states, work events, the baseline of a followed person, sync state | Postgres tables and rows, joined freely  |
| TMDB cache (display data) | a person's biography and dates, the full filmography                             | one document per entity in `entity_docs` |

A row is kept only where Postgres has to join or index it against our data. `person_credits` stays, but only for followed people: their rows are the baseline that new-work notifications diff against, and `GET me/people` and "coming up from people you follow" join them to the viewer's library in SQL.

### `entity_docs`

| Column           | Type            | Meaning                                                                 |
| ---------------- | --------------- | ----------------------------------------------------------------------- |
| `kind`           | text            | `person` today (`EntityDocKind`)                                        |
| `tmdb_id`        | int             | TMDB id of the entity                                                   |
| `schema_version` | integer         | version of the document shape, owned by the module that writes the kind |
| `body`           | bytea           | gzip of the JSON document, compressed in the app                        |
| `fetched_at`     | timestamp       | when the data in the document came from TMDB                            |
| `last_seen_at`   | timestamp, null | last view by a person or a search engine, at most one update a day      |

Primary key `(kind, tmdb_id)` and no other index: the self-host eviction reads the whole table once a day anyway, and without an index on `last_seen_at` the daily seen marker is a cheap in-place (HOT) update. The body is already compressed, so Postgres' own TOAST compression finds nothing to gain on it. No foreign keys: a document can exist without a `people` row and the other way round.

### `DocumentStore` port

`DOCUMENT_STORE` (`domain/ports/document-store.port.ts`) is the way to the table for reads and writes: `get`, `getMany`, `put`, `putMany`, `insertMissing`, `delete`, `markSeen`, `evictToBudget`. Lists of keys go to Postgres as one `jsonb` parameter (`jsonb_to_recordset`), so the statement text is the same for any number of keys. One exception: the (disabled) cleanup of the people module asks Postgres in one statement which people have a current document; it must move to the port before an S3 adapter. The store is opaque: it takes a JSON-serialisable `body` and a `schemaVersion` and gives them back; it never looks inside. The module that owns a kind parses the body and treats a `schemaVersion` it does not know as a miss, so a rollback to an older build that cannot read a newer document simply re-fetches. `put` answers `written`, `not_changed` (the same content, or an older writer) or `too_large`; `putMany` keeps the newest document per key, writes in chunks of 500 (`insertMissing` does the same but never touches an existing document, for backfills) and returns how many rows it wrote and which keys were too large. Neither throws for a large document: the caller decides what to do with it. A stored row of a kind this build does not know, or a body that does not unzip, is a miss (one `warn` per read).

`PostgresDocumentStore` (`infrastructure/`):

- **Compression in the app.** JSON → `gzip` (level 6) → `bytea`. Postgres would compress large values with its own TOAST compression, but only above about 2 KB, and most documents are smaller; compressing in the app keeps the stored size predictable and the same on every Postgres.
- **Size guard.** A body over `ENTITY_DOC_MAX_COMPRESSED_BYTES` (512 KB, seven times the largest person on prod) is not stored (`too_large`); nothing is chunked.
- **No rewrite of unchanged data.** `put` is an upsert that writes only when `fetched_at` is not older than the stored one **and** the compressed body or the schema version differs. gzip of the same JSON by the same Node is the same bytes, so a daily re-sync of a person whose data did not change writes nothing (a self-host on an SD card should not rewrite its data every day). An older writer (the backfill) can never replace what a newer sync wrote. So that `fetched_at` still says when TMDB last gave this data (the 180-day rule), an unchanged document is rewritten once its stored `fetched_at` is more than 7 days older than the incoming one (`ENTITY_DOC_FETCHED_AT_REFRESH_DAYS`): one small write a week per document at most. The comparison is on compressed bytes, so a Node or zlib upgrade that changes the gzip output rewrites each document once, at its next sync.
- **Seen marker.** `markSeen` sets `last_seen_at` only where it is null or older than one day, in the `WHERE`, so a busy page costs one write a day and no read.

### Freshness and the TMDB terms

TMDB allows caching its data for at most six months. `fetched_at` is the time the data came from TMDB, never the time a row was copied (the backfill and a follow that builds rows from a document carry the person's real `credits_synced_at`). The plan, not in this PR:

1. a daily job reads TMDB `/person/changes` and re-syncs changed people that have a document;
2. a purge deletes documents with `fetched_at` older than 180 days that nobody looked at, and re-syncs the rest.

### Backups

Documents are a cache that TMDB can always give again, so they are not backed up: `pg-backup` dumps with `--exclude-table-data` for every table in `BACKUP_EXCLUDE_TABLE_DATA` (default `entity_docs`), the self-host `ratingo backup` excludes `entity_docs` data too. The table itself is in the dump. **A restore starts with an empty cache**, and once the rows of unfollowed people are dropped (the cleanup flag of the people README) their filmographies are only in documents, so they too come back from TMDB on the next view: person pages fill in again on their next view by a person (an interactive sync within the TMDB budgets of the people README), followed people at the next daily sync. Bots get the stored page until then, which after a restore has no filmography.

### Profiles: Cloud Ratingo and Self-host Ratingo

`RATINGO_PROFILE` (`cloud` by default, `selfhost` in the self-host image) picks defaults that differ between the two (`config/entity-docs.config.ts`):

|                 | Cloud | Self-host                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| --------------- | ----- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Document budget | none  | 200 MB                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| Eviction        | none  | once when the worker starts and daily at 03:20 UTC, an in-process cron of the worker (`EntityDocsEvictionJob`, a run is waited for at shutdown, registered only when there is a budget, so Cloud runs nothing and its scheduler and Veronica's system card do not list it): least recently used first (`last_seen_at`, or `fetched_at` for a document nobody viewed yet, so a followed person's document that the daily sync keeps fresh is not the first to go), until the sum of `octet_length(body)` is under the budget; one budget for all kinds |

A self-host that a family uses holds a few thousand people at most, well under 200 MB; the budget is a guard for an instance that a crawler walks. An evicted document is rebuilt on the next view, like after a restore. Cloud has no budget yet: 134 MB for every person ever viewed is cheaper than the rows it replaces.

### When Postgres stops being the right store

Above about 1 GB of documents or 500 000 documents, page cache for a table that is read one row at a time stops paying for itself, and an S3 adapter of the same port (one object per document, the same gzip body, `last_seen_at` in a small Postgres table) becomes cheaper. Nothing else changes, because only the adapter knows where bytes live. Not built now.

### People: how documents are used

Described in full in `people/README.md` ("Person documents"). In short:

- Every person sync writes the document (dual write). The credits in it go through the same diff as the rows (`diffPersonCredits`, then `applyPersonCreditDiff`): the same `isBaseline` flags and the same 10 % tolerance for vote counts, vote average and popularity. **The tolerance exists only so that documents and rows stay identical while both are written and the shadow comparison can be exact.** Unchanged documents are already not rewritten, so the tolerance can go when the rows of unfollowed people are gone.
- A one-time backfill builds documents from existing rows, without TMDB.
- Reads are switched by `PEOPLE_DOCS_READ` (`off`, `shadow`, `on`); `shadow` answers from rows and compares a sample with the document path.
- With `on`, rows are written only for followed people, and new-work events are announced only for them.

## Consequences

- One more table and one more port; the people read path has two sources while rows are being retired.
- Filtering, sorting and paging of a filmography move from SQL into pure domain functions; a person has at most a few thousand credits, so it is one small read and some array work per request.
- A restore or an eviction costs TMDB calls on the next views. The TMDB budgets of the people module bound them.
- Changing the document shape needs a new `schema_version`; old documents are misses and are rebuilt by the next sync.

## Later (not in this ADR's first PR)

- TMDB `/person/changes` refresh and the 180-day purge.
- Title cast and crew as `kind = title_credits`, replacing `media_item_credits` rows for display.
- Drop the rows of unfollowed people (the cleanup flag of the people README), then the indexes that only served them, then `people.biography`.
- S3 adapter past the threshold above.
