import { MediaType } from '@/common/enums/media-type.enum';
import { utcDateFromDayId } from '@/common/utils/date.util';

import { EVENT_FEED_CANDIDATE_LIMIT } from '@/modules/people/domain/constants/work-event.constants';
import { recordingDatabase } from '@/modules/people/testing/recording-postgres.testing';

import { DrizzlePersonEventFeedRepository } from './drizzle-person-event-feed.repository';

const SINCE = utcDateFromDayId('20261205');

describe('DrizzlePersonEventFeedRepository', () => {
  it('reads events of followed, non-adult people after the follow, on titles shown in the catalog or as upcoming', async () => {
    const { db, queries } = recordingDatabase();

    await new DrizzlePersonEventFeedRepository(db).findCandidates('user-1', null);

    const [{ sql, params }] = queries;
    expect(sql).toContain('"user_person_follows"."user_id" = $');
    expect(sql).toContain('"people"."is_adult" = $');
    expect(sql).toContain(
      '"person_work_events"."occurred_at" > "user_person_follows"."created_at"',
    );
    expect(sql).toContain(
      '"person_work_events"."credit_groups" && "user_person_follows"."notify_groups"',
    );
    expect(sql).toMatch(/\(not exists \(.+\) or exists \(.+\)\)/);
    expect(sql).toContain('"catalog_policies"."is_active" = $');
    expect(sql).toContain(
      'order by "person_work_events"."occurred_at" desc, "person_work_events"."id" desc',
    );
    expect(params).toEqual(
      expect.arrayContaining([
        'user-1',
        'catalog',
        'ineligible',
        'upcoming',
        'eligible',
        EVENT_FEED_CANDIDATE_LIMIT,
      ]),
    );
  });

  it('adds the since bound only when it is given', async () => {
    const withSince = recordingDatabase();
    const without = recordingDatabase();

    await new DrizzlePersonEventFeedRepository(withSince.db).findCandidates('user-1', SINCE);
    await new DrizzlePersonEventFeedRepository(without.db).findCandidates('user-1', null);

    const occurredAfter = (sql: string) =>
      sql.split('"person_work_events"."occurred_at" >').length - 1;
    expect(occurredAfter(withSince.queries[0].sql)).toBe(2);
    expect(occurredAfter(without.queries[0].sql)).toBe(1);
    expect(withSince.queries[0].params).toContain(SINCE.toISOString());
  });

  it('maps a row with its catalog title', async () => {
    const occurredAt = '2026-12-09 04:30:00';
    const { db } = recordingDatabase([
      [
        [
          100,
          'Ann',
          null,
          false,
          '2026-12-01 00:00:00',
          ['directing'],
          'announced',
          MediaType.MOVIE,
          550,
          ['directing'],
          ['Director'],
          null,
          'Film',
          '/p.jpg',
          '2027-01-01',
          'Planned',
          occurredAt,
          'media-1',
          'film',
        ],
      ],
    ]);

    const [candidate] = await new DrizzlePersonEventFeedRepository(db).findCandidates(
      'user-1',
      null,
    );

    expect(candidate).toMatchObject({
      personTmdbId: 100,
      notifyGroups: ['directing'],
      titleTmdbId: 550,
      titleStatus: 'Planned',
      media: { id: 'media-1', slug: 'film' },
    });
    expect(candidate.occurredAt).toBeInstanceOf(Date);
  });
});
