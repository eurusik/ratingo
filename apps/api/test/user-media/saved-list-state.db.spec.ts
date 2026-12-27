import { randomUUID } from 'node:crypto';

import { drizzle } from 'drizzle-orm/postgres-js';
import * as postgres from 'postgres';

import * as schema from '@/database/schema';
import { DrizzleUserSavedItemRepository } from '@/modules/user-actions/infrastructure/repositories/drizzle-user-saved-item.repository';

const DATABASE_URL = process.env.REVIEWS_DATABASE_URL;
const describeWithDatabase = DATABASE_URL ? describe : describe.skip;

describeWithDatabase('library state in the saved list on a migrated database', () => {
  let client: postgres.Sql;
  let repo: DrizzleUserSavedItemRepository;
  let viewerId: string;
  let strangerId: string;
  let mediaItemId: string;

  async function addUser(): Promise<string> {
    const id = randomUUID();
    await client`insert into users (id, email, username, password_hash)
      values (${id}, ${`${id}@example.com`}, ${id.slice(0, 20)}, 'unused')`;
    return id;
  }

  async function finish(userId: string, rating: number | null): Promise<void> {
    await client`insert into user_media_state (user_id, media_item_id, state, rating)
      values (${userId}, ${mediaItemId}, 'completed', ${rating})`;
  }

  async function savedByViewer() {
    const items = await repo.listWithMedia(viewerId, 'for_later');
    return items.map(({ mediaItemId: id, state, rating }) => ({ id, state, rating }));
  }

  beforeAll(() => {
    client = postgres(DATABASE_URL as string, { max: 1 });
    repo = new DrizzleUserSavedItemRepository(drizzle(client, { schema }));
  });

  beforeEach(async () => {
    viewerId = await addUser();
    strangerId = await addUser();
    mediaItemId = randomUUID();
    await client`insert into media_items (id, type, tmdb_id, title, slug)
      values (${mediaItemId}, 'movie', ${Math.floor(Math.random() * 1_000_000_000)},
        'Seen Before', ${`seen-${mediaItemId}`})`;
    await client`insert into user_saved_items (user_id, media_item_id, list)
      values (${viewerId}, ${mediaItemId}, 'for_later')`;
  });

  afterEach(async () => {
    await client`delete from media_items where id = ${mediaItemId}`;
    await client`delete from users where id in ${client([viewerId, strangerId])}`;
  });

  afterAll(async () => {
    await client.end({ timeout: 2 });
  });

  it('tells a title the viewer has already seen', async () => {
    await finish(viewerId, 80);

    await expect(savedByViewer()).resolves.toEqual([
      { id: mediaItemId, state: 'completed', rating: 80 },
    ]);
  });

  it('keeps one row without a state when only somebody else has seen it', async () => {
    await finish(strangerId, 90);

    await expect(savedByViewer()).resolves.toEqual([
      { id: mediaItemId, state: null, rating: null },
    ]);
  });
});
