import { MediaType } from '@/common/enums/media-type.enum';
import { utcDateFromDayId } from '@/common/utils/date.util';
import { recordingDatabase } from '@/modules/people/testing/recording-postgres.testing';

import { KnownPeopleQuery } from './known-people.query';

function queryOver(rows: unknown[]) {
  const recording = recordingDatabase([[], rows as never]);
  const db = { transaction: jest.fn((work: (tx: unknown) => unknown) => work(recording.db)) };
  return { query: new KnownPeopleQuery(db as never), db, queries: recording.queries };
}

const ROW = {
  person_tmdb_id: 1190668,
  in_cast: true,
  in_crew: false,
  media_item_id: 'little-women',
  type: MediaType.MOVIE,
  slug: 'malenki-zhinky',
  title: 'Маленькі жінки',
  poster_path: '/lw.jpg',
  activity_at: '2026-11-01T00:00:00.000Z',
};

describe('KnownPeopleQuery', () => {
  it('turns JIT off for its own transaction only', async () => {
    const { query, db, queries } = queryOver([]);

    await query.execute('user-1', 'title-1');

    expect(db.transaction).toHaveBeenCalledTimes(1);
    expect(queries[0].sql).toBe('SET LOCAL jit = off');
  });

  it('maps each row to a match with its activity time', async () => {
    const { query } = queryOver([ROW]);

    const matches = await query.execute('user-1', 'title-1');

    expect(matches).toEqual([
      {
        personTmdbId: 1190668,
        inCast: true,
        inCrew: false,
        mediaItemId: 'little-women',
        type: MediaType.MOVIE,
        slug: 'malenki-zhinky',
        title: 'Маленькі жінки',
        posterPath: '/lw.jpg',
        activityAt: utcDateFromDayId('20261101'),
      },
    ]);
  });

  it('scopes the library to the viewer, the watched states and ready titles other than this one', async () => {
    const { query, queries } = queryOver([]);

    await query.execute('user-1', 'title-1');

    const [, { sql, params }] = queries;
    expect(params).toEqual(
      expect.arrayContaining(['user-1', 'title-1', 'watching', 'completed', 'paused', 'caught_up']),
    );
    expect(params).not.toContain('planned');
    expect(params).not.toContain('dropped');
    expect(sql).toContain('ums.media_item_id <>');
    expect(sql).toContain('mi.deleted_at IS NULL');
    expect(sql).toContain('mi.ingestion_status =');
  });

  it('falls back to the short credits only for kinds without full rows and skips adult people', async () => {
    const { query, queries } = queryOver([]);

    await query.execute('user-1', 'title-1');

    const [, { sql, params }] = queries;
    expect(sql.match(/NOT EXISTS/g)).toHaveLength(3);
    expect(sql).toContain('person.tmdb_id = hits.person_tmdb_id AND person.is_adult');
    expect(sql).toContain('LIMIT');
    expect(params).toContain(5000);
  });
});
