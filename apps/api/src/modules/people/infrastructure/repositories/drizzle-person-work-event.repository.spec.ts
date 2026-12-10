import { MediaType } from '@/common/enums/media-type.enum';

import { recordingDatabase } from '@/modules/people/testing/recording-postgres.testing';

import { DrizzlePersonWorkEventRepository } from './drizzle-person-work-event.repository';

const title = { mediaType: MediaType.MOVIE, titleTmdbId: 550 };
const SINCE = new Date('2026-11-09T12:00:00.000Z');

describe('DrizzlePersonWorkEventRepository', () => {
  it('looks up catalog statuses of ready titles in chunks', async () => {
    const titles = Array.from({ length: 201 }, (_, index) => ({
      mediaType: MediaType.SHOW,
      titleTmdbId: index + 1,
    }));
    const { db, queries } = recordingDatabase([[[MediaType.SHOW, 1, 'Planned']], []]);

    const statuses = await new DrizzlePersonWorkEventRepository(db).findCatalogStatuses(titles);

    expect(queries).toHaveLength(2);
    expect(queries[0].sql).toContain('"media_items"."deleted_at" is null');
    expect(queries[0].sql).toContain('"media_items"."ingestion_status" = $');
    expect([...statuses]).toEqual([['show_1', 'Planned']]);
  });

  it('looks up the next airing of ready shows only, from regular seasons and episodes', async () => {
    const { db, queries } = recordingDatabase([
      [
        [1399, '2027-01-05'],
        [1400, null],
      ],
    ]);

    const airings = await new DrizzlePersonWorkEventRepository(db).findNextAirings(
      [
        { mediaType: MediaType.SHOW, titleTmdbId: 1399 },
        { mediaType: MediaType.SHOW, titleTmdbId: 1400 },
        title,
      ],
      SINCE,
    );

    const [{ sql, params }] = queries;
    expect(queries).toHaveLength(1);
    expect(sql).toContain('to_char(least(case when "shows"."next_air_date" > $');
    expect(sql).toContain('min("episodes"."air_date")');
    expect(sql).toContain('min("seasons"."air_date")');
    expect(sql).toContain('"seasons"."number" > $');
    expect(sql).toContain('"media_items"."ingestion_status" = $');
    expect(params).toEqual(expect.arrayContaining([SINCE.toISOString(), 0, 1399, 1400]));
    expect(params).not.toContain(550);
    expect([...airings]).toEqual([['show_1399', '2027-01-05']]);
  });

  it('asks nothing when no show is among the titles', async () => {
    const { db, queries } = recordingDatabase();

    const airings = await new DrizzlePersonWorkEventRepository(db).findNextAirings([title], SINCE);

    expect(queries).toEqual([]);
    expect(airings.size).toBe(0);
  });

  it('finds open non-baseline credits of a title that have no announced event', async () => {
    const { db, queries } = recordingDatabase();

    await new DrizzlePersonWorkEventRepository(db).findOpenCreditsOfTitle(title);

    const [{ sql, params }] = queries;
    expect(sql).toContain('"person_credits"."is_baseline" = $');
    expect(sql).toContain('not exists (select 1 from "person_work_events"');
    expect(sql).toContain('"person_work_events"."person_id" = "person_credits"."person_id"');
    expect(params).toEqual(expect.arrayContaining([MediaType.MOVIE, 550, 'announced', '']));
  });

  it('limits import candidates to followed people, recent credits and titles not ready', async () => {
    const { db, queries } = recordingDatabase();

    await new DrizzlePersonWorkEventRepository(db).findFollowedOpenCreditsNotReady('p-1', SINCE);

    const [{ sql, params }] = queries;
    expect(sql).toContain('("media_items"."id" is null or not (');
    expect(sql).toContain('"person_credits"."first_seen_at" >= $');
    expect(sql).toContain('then $');
    expect(sql).toContain('exists (select 1 from "user_person_follows"');
    expect(sql).toContain('"user_person_follows"."person_id" = "person_credits"."person_id"');
    expect(sql).toContain(
      '("user_person_follows"."notify_groups" is null or "user_person_follows"."notify_groups" && "person_credits"."credit_groups")',
    );
    expect(params).toEqual(
      expect.arrayContaining([SINCE.toISOString(), 'absent', 'ready', 'unavailable']),
    );
  });

  it('treats only unnotified events of the notify window after a follow as notifiable', async () => {
    const { db, queries } = recordingDatabase([
      [[MediaType.MOVIE, 550, 'unavailable', '2026-12-08 10:00:00']],
      [],
    ]);
    const repository = new DrizzlePersonWorkEventRepository(db);

    const titles = await repository.findNotifiableTitles('p-1', SINCE);
    const pending = await repository.hasNotifiableEvents(title, SINCE);

    expect(titles).toEqual([
      {
        ...title,
        catalogPresence: 'unavailable',
        lastOccurredAt: new Date('2026-12-08T10:00:00.000Z'),
      },
    ]);
    expect(pending).toBe(false);
    expect(queries[0].sql).toContain('max("person_work_events"."occurred_at")');
    expect(queries[0].sql).toContain(
      'group by "person_work_events"."media_type", "person_work_events"."title_tmdb_id", "media_items"."id"',
    );
    for (const { sql, params } of queries) {
      expect(sql).toContain('"person_work_events"."notified_at" is null');
      expect(sql).toContain('"person_work_events"."occurred_at" >= $');
      expect(sql).toContain(
        '"user_person_follows"."created_at" < "person_work_events"."occurred_at"',
      );
      expect(sql).toContain(
        '("user_person_follows"."notify_groups" is null or "user_person_follows"."notify_groups" && "person_work_events"."credit_groups")',
      );
      expect(params).toContain(SINCE.toISOString());
    }
  });

  it('inserts events once with ON CONFLICT DO NOTHING', async () => {
    const { db, queries } = recordingDatabase([[['event-1']]]);

    const written = await new DrizzlePersonWorkEventRepository(db).insertEvents([
      {
        personId: 'p-1',
        ...title,
        kind: 'announced',
        dedupeKey: '',
        creditGroups: ['acting'],
        jobs: [],
        character: null,
        title: 'Film',
        posterPath: null,
        releaseDate: null,
        titleStatus: 'Planned',
        occurredAt: new Date('2026-12-09T00:00:00.000Z'),
      },
    ]);

    expect(written).toBe(1);
    expect(queries[0].sql).toContain(
      'on conflict ("person_id","media_type","title_tmdb_id","kind","dedupe_key") do nothing',
    );
  });
});
