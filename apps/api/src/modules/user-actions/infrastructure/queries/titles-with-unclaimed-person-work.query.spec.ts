import { recordingDatabase } from '@/modules/user-actions/testing/recording-postgres.testing';

import { TitlesWithUnclaimedPersonWorkQuery } from './titles-with-unclaimed-person-work.query';

const SINCE = new Date('2026-11-09T12:00:00Z');

describe('TitlesWithUnclaimedPersonWorkQuery', () => {
  it('selects only ready titles eligible in the catalog or as upcoming under the active policy', async () => {
    const { db, queries } = recordingDatabase();

    await new TitlesWithUnclaimedPersonWorkQuery(db).execute(SINCE, 500);

    const [{ sql, params }] = queries;
    expect(sql).toContain('"media_items"."deleted_at" is null');
    expect(sql).toContain('"media_items"."ingestion_status" = $');
    expect(sql).toContain('"catalog_policies"."is_active" = $');
    expect(sql).toContain(
      '"catalog_policies"."version" = "media_catalog_evaluations"."policy_version"',
    );
    expect(sql).toContain('"media_catalog_evaluations"."context" in ($');
    expect(sql).toContain('"media_catalog_evaluations"."status" = $');
    expect(params).toEqual(expect.arrayContaining(['catalog', 'upcoming', 'eligible']));
  });

  it('selects only titles with a follower who followed before the event and wants its role', async () => {
    const { db, queries } = recordingDatabase();

    await new TitlesWithUnclaimedPersonWorkQuery(db).execute(SINCE, 500);

    const [{ sql }] = queries;
    expect(sql).toContain(
      '"user_person_follows"."created_at" < "person_work_events"."occurred_at"',
    );
    expect(sql).toContain('"user_person_follows"."notify_groups" is null');
    expect(sql).toContain('"people"."is_adult" = $');
    expect(sql).toContain('"person_work_events"."notified_at" is null');
  });

  it('orders titles by their newest unclaimed event first', async () => {
    const { db, queries } = recordingDatabase();

    await new TitlesWithUnclaimedPersonWorkQuery(db).execute(SINCE, 500);

    const [{ sql, params }] = queries;
    expect(sql).toContain('order by max("person_work_events"."occurred_at") desc');
    expect(params).toEqual(expect.arrayContaining([500]));
  });
});
