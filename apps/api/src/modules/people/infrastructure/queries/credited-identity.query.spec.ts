import { recordingDatabase } from '@/modules/people/testing/recording-postgres.testing';

import { CreditedIdentityQuery } from './credited-identity.query';

describe('CreditedIdentityQuery', () => {
  it('describes a person as the last synced of their live titles does, short credits first', async () => {
    const { db, queries } = recordingDatabase([
      [{ name: 'Kriti Sanon', profile_path: '/kriti.jpg' }] as never,
    ]);

    const result = await new CreditedIdentityQuery(db).execute(7);

    expect(result).toEqual({ tmdbId: 7, name: 'Kriti Sanon', profilePath: '/kriti.jpg' });
    const text = queries[0].sql.replace(/\s+/g, ' ');
    expect(text).toContain('WHERE credit.person_tmdb_id = $1::int');
    expect(text).toContain('WHERE title.deleted_at IS NULL');
    expect(text).toContain("WHERE entry ->> 'tmdbId' = ($");
    expect(text).toContain('jsonb_typeof(titles.credits -> $');
    expect(text).toContain('ORDER BY updated_at DESC, source, title_id, position LIMIT 1');
    expect(text).toContain("NULLIF(btrim(credit.name), '') IS NOT NULL");
    expect(queries[0].params).toEqual(expect.arrayContaining([7, 'cast', 'crew']));
  });

  it('finds no identity for a person nobody is credited as', async () => {
    const { db } = recordingDatabase([[{ name: null, profile_path: null }] as never]);

    await expect(new CreditedIdentityQuery(db).execute(7)).resolves.toBeNull();
  });
});
