import { type SQL } from 'drizzle-orm';
import { PgDialect } from 'drizzle-orm/pg-core';
import { drizzle } from 'drizzle-orm/postgres-js';

import { MediaType } from '@/common/enums/media-type.enum';
import { DatabaseException } from '@/common/exceptions/database.exception';
import * as schema from '@/database/schema';
import { type FullCastCredit, type FullCrewCredit } from '@/modules/shared/contracts';

import { createDrizzleThenable } from '../__test__/drizzle-mock.utils';
import { toCastInserts } from '../mappers/media-credit-rows.mapper';
import { type StoredPeople } from '@/modules/catalog/domain/utils/credited-person.utils';

import { DrizzleMediaCreditsRepository } from './drizzle-media-credits.repository';

const castCredit = (overrides: Partial<FullCastCredit> = {}): FullCastCredit => ({
  personTmdbId: 1,
  name: 'Денні Вільньов',
  originalName: 'Denis Villeneuve',
  profilePath: '/d.jpg',
  characters: ['Himself'],
  billingOrder: 0,
  episodeCount: null,
  ...overrides,
});

const crewCredit = (overrides: Partial<FullCrewCredit> = {}): FullCrewCredit => ({
  personTmdbId: 2,
  name: 'Ганс Ціммер',
  originalName: 'Hans Zimmer',
  profilePath: null,
  department: 'Sound',
  job: 'Original Music Composer',
  episodeCount: null,
  ...overrides,
});

function fakeTx(storedRowsPerKind: unknown[][] = []) {
  const pending = [...storedRowsPerKind];
  const insertChain = createDrizzleThenable();
  const deleteChain = createDrizzleThenable();
  return {
    select: jest.fn(() => createDrizzleThenable(pending.shift() ?? [], undefined, ['for'])),
    delete: jest.fn(() => deleteChain),
    insert: jest.fn(() => insertChain),
    insertChain,
  };
}

function repository(db: unknown = {}, people: StoredPeople = new Map()) {
  return new DrizzleMediaCreditsRepository(
    db as never,
    {
      fetch: jest.fn().mockResolvedValue(people),
    } as never,
  );
}

describe('DrizzleMediaCreditsRepository', () => {
  describe('replace', () => {
    it('rewrites a kind whose credits changed', async () => {
      const tx = fakeTx([[], []]);

      await repository().replace(tx, 'media-1', {
        cast: [castCredit(), castCredit({ personTmdbId: 3, billingOrder: 1 })],
        crew: [crewCredit()],
      });

      expect(tx.delete).toHaveBeenCalledTimes(2);
      expect(tx.insertChain.values).toHaveBeenCalledWith([
        expect.objectContaining({
          mediaItemId: 'media-1',
          kind: 'cast',
          position: 0,
          personTmdbId: 1,
        }),
        expect.objectContaining({ kind: 'cast', position: 1, personTmdbId: 3 }),
      ]);
      expect(tx.insertChain.values).toHaveBeenCalledWith([
        expect.objectContaining({ kind: 'crew', position: 0, job: 'Original Music Composer' }),
      ]);
    });

    it('keeps the stored rows of a kind TMDB did not return', async () => {
      const tx = fakeTx([[]]);

      await repository().replace(tx, 'media-1', { cast: null, crew: [crewCredit()] });

      expect(tx.select).toHaveBeenCalledTimes(1);
      expect(tx.delete).toHaveBeenCalledTimes(1);
      expect(tx.insertChain.values).toHaveBeenCalledWith([
        expect.objectContaining({ kind: 'crew' }),
      ]);
    });

    it('writes nothing when the stored rows are the same', async () => {
      const cast = [castCredit()];
      const tx = fakeTx([toCastInserts('media-1', cast)]);

      await repository().replace(tx, 'media-1', { cast, crew: null });

      expect(tx.delete).not.toHaveBeenCalled();
      expect(tx.insert).not.toHaveBeenCalled();
    });

    it('stores at most the cast limit, keeping the people with the most episodes', async () => {
      const tx = fakeTx([[]]);
      const cast = Array.from({ length: 2500 }, (_, i) =>
        castCredit({ personTmdbId: i + 1, billingOrder: i, episodeCount: i % 7 === 0 ? 40 : 1 }),
      );

      await repository().replace(tx, 'media-1', { cast, crew: null });

      const written: Array<{ episodeCount: number }> = tx.insertChain.values.mock.calls.flatMap(
        ([rows]: [Array<{ episodeCount: number }>]) => rows,
      );
      expect(written).toHaveLength(300);
      expect(
        written.filter((row: { episodeCount: number }) => row.episodeCount === 40),
      ).toHaveLength(300);
    });

    it('inserts a long crew in chunks of a thousand rows at most', async () => {
      const tx = fakeTx([[]]);
      const crew = Array.from({ length: 2500 }, (_, i) => crewCredit({ personTmdbId: i + 1 }));

      await repository().replace(tx, 'media-1', { cast: null, crew });

      expect(tx.insertChain.values).toHaveBeenCalledTimes(1);
      expect(tx.insertChain.values.mock.calls[0][0]).toHaveLength(600);
    });
  });

  describe('findBySlug', () => {
    const stubDb = (title: unknown[], rows: unknown[]) => {
      const results = [title, rows];
      return { select: jest.fn(() => createDrizzleThenable(results.shift() ?? [])) };
    };

    it('returns null for an unknown, unready or deleted title', async () => {
      await expect(repository(stubDb([], [])).findBySlug(MediaType.MOVIE, 'x')).resolves.toBeNull();
    });

    it('reads stored rows and takes names and photos from people', async () => {
      const rows = [
        { ...toCastInserts('media-1', [castCredit()])[0], characters: ['Himself'] },
        {
          mediaItemId: 'media-1',
          kind: 'crew',
          position: 0,
          personTmdbId: 2,
          name: 'Ганс Ціммер',
          originalName: 'Hans Zimmer',
          profilePath: null,
          characters: null,
          billingOrder: null,
          episodeCount: 4,
          department: 'Sound',
          job: 'Original Music Composer',
        },
      ];
      const people: StoredPeople = new Map([
        [1, { name: 'Дені Вільнев', profilePath: null, isStub: false }],
      ]);

      const record = await repository(
        stubDb([{ id: 'media-1', shortCredits: { cast: [], crew: [] }, totalEpisodes: 10 }], rows),
        people,
      ).findBySlug(MediaType.SHOW, 'dune');

      expect(record).toEqual({
        totalEpisodes: 10,
        credits: {
          cast: [
            {
              tmdbId: 1,
              name: 'Дені Вільнев',
              originalName: 'Denis Villeneuve',
              profilePath: '/d.jpg',
              isStub: false,
              position: 0,
              characters: ['Himself'],
              billingOrder: 0,
              episodeCount: null,
            },
          ],
          crew: [
            {
              tmdbId: 2,
              name: 'Ганс Ціммер',
              originalName: 'Hans Zimmer',
              profilePath: null,
              isStub: true,
              position: 0,
              department: 'Sound',
              job: 'Original Music Composer',
              episodeCount: 4,
            },
          ],
        },
      });
    });

    it('falls back to the short credits of a title that was not synced since', async () => {
      const shortCredits = {
        cast: [
          { tmdbId: 5, name: 'Брад Пітт', character: 'Tyler', profilePath: null, order: 0 },
          { tmdbId: 7, name: 'Хтось', character: 'Unknown', profilePath: null, order: 1 },
        ],
        crew: [
          {
            tmdbId: 6,
            name: 'Девід Фінчер',
            job: 'Director',
            department: 'Directing',
            profilePath: null,
          },
        ],
      };

      const record = await repository(
        stubDb([{ id: 'media-1', shortCredits, totalEpisodes: null }], []),
        new Map([[5, { name: 'Бред Пітт', profilePath: '/b.jpg', isStub: true }]]),
      ).findBySlug(MediaType.MOVIE, 'fight-club');

      expect(record?.credits.cast.slice(0, 1)).toEqual([
        {
          tmdbId: 5,
          name: 'Бред Пітт',
          originalName: null,
          profilePath: '/b.jpg',
          isStub: true,
          position: 0,
          characters: ['Tyler'],
          billingOrder: 0,
          episodeCount: null,
        },
      ]);
      expect(record?.credits.cast[1].characters).toEqual([]);
      expect(record?.credits.crew[0]).toMatchObject({ tmdbId: 6, job: 'Director' });
    });
  });

  describe('store', () => {
    it('locks the title row before replacing its credits in one transaction', async () => {
      const tx = fakeTx([[{ id: 'media-1' }], []]);
      const db = { transaction: jest.fn((work: (t: unknown) => Promise<void>) => work(tx)) };

      await repository(db).store('media-1', { cast: [castCredit()], crew: null });

      expect(db.transaction).toHaveBeenCalledTimes(1);
      const lock = tx.select.mock.results[0].value;
      expect(lock.for).toHaveBeenCalledWith('update');
      expect(tx.insertChain.values).toHaveBeenCalledWith([
        expect.objectContaining({ mediaItemId: 'media-1', kind: 'cast', personTmdbId: 1 }),
      ]);
    });

    it('writes nothing for a title row that no longer exists', async () => {
      const tx = fakeTx([[]]);
      const db = { transaction: jest.fn((work: (t: unknown) => Promise<void>) => work(tx)) };

      await repository(db).store('media-1', { cast: [castCredit()], crew: null });

      expect(tx.select).toHaveBeenCalledTimes(1);
      expect(tx.insert).not.toHaveBeenCalled();
    });
  });

  describe('credits refresh queries', () => {
    const storedCredits =
      'select 1 from "media_item_credits" where "media_item_credits"."media_item_id" = "media_items"."id"';
    const dialect = new PgDialect();
    const queryBuilder = drizzle.mock({ schema });

    function recordingDb(rows: unknown[] | Error) {
      const result = rows instanceof Error ? Promise.reject(rows) : Promise.resolve(rows);
      result.catch(() => undefined);
      const chain = {
        from: jest.fn().mockReturnThis(),
        where: jest.fn().mockReturnThis(),
        orderBy: jest.fn().mockReturnThis(),
        limit: jest.fn().mockReturnValue(result),
      };
      const select = jest.fn((fields: Record<string, SQL>) =>
        'one' in fields ? queryBuilder.select(fields) : chain,
      );
      const render = (fragment: unknown) => dialect.sqlToQuery(fragment as SQL);
      return {
        db: { select },
        chain,
        where: () => render(chain.where.mock.calls[0][0]),
        selected: (field: string) => render(select.mock.calls.at(-1)![0][field]).sql,
        order: () => chain.orderBy.mock.calls[0].map((part: unknown) => render(part).sql),
      };
    }

    it('finds a ready title with whether it has stored credits', async () => {
      const target = {
        mediaItemId: 'media-1',
        tmdbId: 550,
        type: MediaType.MOVIE,
        fullCreditsStored: false,
      };
      const { db, where, selected } = recordingDb([target]);

      await expect(repository(db).findRefreshTarget('media-1')).resolves.toEqual(target);
      expect(selected('fullCreditsStored')).toBe(`exists ((${storedCredits}))`);
      const { sql, params } = where();
      expect(sql).toContain('"media_items"."ingestion_status" = $');
      expect(sql).toContain('"media_items"."deleted_at" is null');
      expect(params).toEqual(expect.arrayContaining(['media-1', 'ready']));
    });

    it('gives null for a title that is not ready or was deleted', async () => {
      await expect(repository(recordingDb([]).db).findRefreshTarget('media-1')).resolves.toBeNull();
    });

    it('lists up to the limit of ready titles without credits, trending then popular first', async () => {
      const { db, chain, where, order } = recordingDb([{ id: 'm-2' }, { id: 'm-1' }]);

      await expect(repository(db).findTitlesWithoutCredits(20)).resolves.toEqual(['m-2', 'm-1']);
      expect(where().sql).toContain(`not exists (${storedCredits})`);
      expect(order()).toEqual([
        '"media_items"."trending_rank" asc nulls last',
        '"media_items"."popularity" desc nulls last',
        '"media_items"."id" asc',
      ]);
      expect(chain.limit).toHaveBeenCalledWith(20);
    });

    it('wraps database failures in DatabaseException', async () => {
      await expect(
        repository(recordingDb(new Error('connection lost')).db).findTitlesWithoutCredits(20),
      ).rejects.toBeInstanceOf(DatabaseException);
    });
  });
});
