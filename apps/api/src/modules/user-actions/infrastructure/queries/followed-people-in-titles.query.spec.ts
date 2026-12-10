import { recordingDatabase } from '@/modules/user-actions/testing/recording-postgres.testing';

import { FollowedPeopleInTitlesQuery } from './followed-people-in-titles.query';

describe('FollowedPeopleInTitlesQuery', () => {
  it('names only people the user followed before the event, in the roles the follow asks for', async () => {
    const { db, queries } = recordingDatabase();

    await new FollowedPeopleInTitlesQuery(db).execute('user-1', ['media-1'], 3);

    const [{ sql, params }] = queries;
    expect(sql).toContain(
      '"user_person_follows"."created_at" < "person_work_events"."occurred_at"',
    );
    expect(sql).toContain('"user_person_follows"."user_id" = $');
    expect(sql).toContain('"user_person_follows"."notify_groups" is null');
    expect(sql).toContain(
      '"user_person_follows"."notify_groups" && "person_work_events"."credit_groups"',
    );
    expect(params).toEqual(expect.arrayContaining(['user-1', 'media-1', 3]));
  });

  it('reads the credit groups of the event and the follow to name the roles', async () => {
    const { db, queries } = recordingDatabase();

    await new FollowedPeopleInTitlesQuery(db).execute('user-1', ['media-1'], 3);

    const [{ sql }] = queries;
    expect(sql).toContain('"person_work_events"."credit_groups"');
    expect(sql).toContain('"user_person_follows"."notify_groups"');
  });

  it('maps a title without matching followed people to no entry', async () => {
    const { db } = recordingDatabase([[]]);

    const people = await new FollowedPeopleInTitlesQuery(db).execute('user-1', ['media-1'], 3);

    expect(people.size).toBe(0);
  });

  it('skips the database when there are no titles', async () => {
    const { db, queries } = recordingDatabase();

    await expect(new FollowedPeopleInTitlesQuery(db).execute('user-1', [], 3)).resolves.toEqual(
      new Map(),
    );

    expect(queries).toHaveLength(0);
  });
});
