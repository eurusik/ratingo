import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { drizzle } from 'drizzle-orm/postgres-js';
import * as postgres from 'postgres';

import * as schema from '@/database/schema';
import type { FavoriteUpdatesQuery } from '@/modules/user-media/infrastructure/queries/favorite-updates.query';
import { DrizzleUserMediaStateRepository } from '@/modules/user-media/infrastructure/repositories/drizzle-user-media-state.repository';

const DATABASE_URL = process.env.REVIEWS_DATABASE_URL;
const describeWithDatabase = DATABASE_URL ? describe : describe.skip;
const MIGRATION = readFileSync(
  join(__dirname, '../../drizzle_v2/0080_imports_as_one_action.sql'),
  'utf8',
).split('--> statement-breakpoint');

describeWithDatabase('library entries created by an import', () => {
  let client: postgres.Sql;
  let states: DrizzleUserMediaStateRepository;
  let userId: string;
  let first: string;
  let second: string;

  async function addMovie(): Promise<string> {
    const id = randomUUID();
    await client`insert into media_items (id, type, tmdb_id, title, slug)
      values (${id}, 'movie', ${Math.floor(Math.random() * 1_000_000_000)}, 'Imported', ${`imported-${id}`})`;
    return id;
  }

  async function addUser(): Promise<string> {
    const id = randomUUID();
    await client`insert into users (id, email, username) values (${id}, ${`${id}@example.test`}, ${id})`;
    return id;
  }

  const importTitles = (mediaItemIds: string[], { overwrite = false } = {}) =>
    states.bulkImport(
      userId,
      mediaItemIds.map((mediaItemId) => ({
        mediaItemId,
        state: 'completed',
        rating: 80,
        watchedAt: null,
      })),
      overwrite,
    );

  const rate = (mediaItemId: string, rating: number) =>
    states.upsertWithGuard({ userId, mediaItemId, state: 'completed', rating }, () => undefined);

  async function isMarked(mediaItemId: string): Promise<boolean> {
    const [row] = await client`select created_by_import from user_media_state
      where user_id = ${userId} and media_item_id = ${mediaItemId}`;
    return row.created_by_import;
  }

  beforeAll(() => {
    client = postgres(DATABASE_URL as string, { max: 2, onnotice: () => undefined });
    states = new DrizzleUserMediaStateRepository(
      drizzle(client, { schema }),
      {} as FavoriteUpdatesQuery,
    );
  });

  afterAll(async () => {
    await client?.end({ timeout: 2 });
  });

  beforeEach(async () => {
    userId = await addUser();
    first = await addMovie();
    second = await addMovie();
  });

  afterEach(async () => {
    await client`delete from users where id = ${userId}`;
    await client`delete from media_items where id in ${client([first, second])}`;
  });

  it.each([false, true])('are marked when overwriting is %s', async (overwrite) => {
    await importTitles([first, second], { overwrite });

    expect(await isMarked(first)).toBe(true);
    expect(await isMarked(second)).toBe(true);
  });

  it.each([false, true])(
    'do not include one the person added before, when overwriting is %s',
    async (overwrite) => {
      await rate(first, 60);
      await importTitles([first, second], { overwrite });

      expect(await isMarked(first)).toBe(false);
      expect(await isMarked(second)).toBe(true);
    },
  );

  it('stay marked after the person rates the title, and lose the mark when it is added anew', async () => {
    await importTitles([first]);
    await rate(first, 90);
    expect(await isMarked(first)).toBe(true);

    await client`delete from user_media_state where user_id = ${userId} and media_item_id = ${first}`;
    await rate(first, 90);
    expect(await isMarked(first)).toBe(false);
  });

  describe('before the mark existed', () => {
    async function runMigration(): Promise<void> {
      for (const statement of MIGRATION) await client.unsafe(statement);
    }

    async function addEntry(mediaItemId: string, createdAt: string): Promise<void> {
      await client`insert into user_media_state (user_id, media_item_id, state, created_at)
        values (${userId}, ${mediaItemId}, 'completed', ${createdAt}::timestamp)`;
    }

    async function addLinkedItem(mediaItemId: string, alreadyExisted: boolean | null) {
      const [batch] = await client`insert into import_batches (user_id, source, total_items)
        values (${userId}, 'kinorium', 1) returning id`;
      await client`insert into import_pending_items
        (batch_id, title, state, status, media_item_id, already_existed, created_at, updated_at)
        values (${batch.id}, 'Imported', 'completed', 'done', ${mediaItemId}, ${alreadyExisted},
          '2026-12-24 10:00:00+00', '2026-12-24 10:20:00+00')`;
    }

    it('titles saved in one transaction are recognised, a lone one is not', async () => {
      const third = await addMovie();
      await addEntry(first, '2026-12-24 10:00:00.123456');
      await addEntry(second, '2026-12-24 10:00:00.123456');
      await addEntry(third, '2026-12-24 10:00:00.123457');
      await runMigration();
      await runMigration();

      expect(await isMarked(first)).toBe(true);
      expect(await isMarked(second)).toBe(true);
      expect(await isMarked(third)).toBe(false);
      await client`delete from media_items where id = ${third}`;
    });

    it('a title linked in the background is recognised only when the import created it', async () => {
      await addEntry(first, '2026-12-24 10:05:00');
      await addLinkedItem(first, false);
      await addEntry(second, '2026-12-20 10:05:00');
      await addLinkedItem(second, false);
      await runMigration();

      expect(await isMarked(first)).toBe(true);
      expect(await isMarked(second)).toBe(false);
    });

    it('a title that was already in the library is left alone', async () => {
      await addEntry(first, '2026-12-24 10:05:00');
      await addLinkedItem(first, true);
      await runMigration();

      expect(await isMarked(first)).toBe(false);
    });
  });
});
