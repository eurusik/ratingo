import { MediaType } from '@/common/enums/media-type.enum';

import { recordingDatabase } from '@/modules/people/testing/recording-postgres.testing';

import { DrizzlePersonWorkEventRepository } from './drizzle-person-work-event.repository';

const title = { mediaType: MediaType.MOVIE, titleTmdbId: 550 };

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

  it('finds open non-baseline credits of a title that have no announced event', async () => {
    const { db, queries } = recordingDatabase();

    await new DrizzlePersonWorkEventRepository(db).findOpenCreditsOfTitle(title);

    const [{ sql, params }] = queries;
    expect(sql).toContain('"person_credits"."is_baseline" = $');
    expect(sql).toContain('not exists (select 1 from "person_work_events"');
    expect(sql).toContain('"person_work_events"."person_id" = "person_credits"."person_id"');
    expect(params).toEqual(expect.arrayContaining([MediaType.MOVIE, 550, 'announced', '']));
  });

  it('limits import candidates to followed people and titles outside the catalog', async () => {
    const { db, queries } = recordingDatabase();

    await new DrizzlePersonWorkEventRepository(db).findFollowedOpenCreditsOutsideCatalog('p-1');

    expect(queries[0].sql).toContain('"media_items"."id" is null');
    expect(queries[0].sql).toContain('exists (select 1 from "user_person_follows"');
  });

  it('treats only unnotified events after a follow as notifiable', async () => {
    const { db, queries } = recordingDatabase([[[MediaType.MOVIE, 550, null]], []]);
    const repository = new DrizzlePersonWorkEventRepository(db);

    const titles = await repository.findNotifiableTitles('p-1');
    const pending = await repository.hasNotifiableEvents(title);

    expect(titles).toEqual([{ ...title, inCatalog: false }]);
    expect(pending).toBe(false);
    for (const { sql } of queries) {
      expect(sql).toContain('"person_work_events"."notified_at" is null');
      expect(sql).toContain(
        '"user_person_follows"."created_at" < "person_work_events"."occurred_at"',
      );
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
