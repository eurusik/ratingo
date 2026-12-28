import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { eq } from 'drizzle-orm';
import { drizzle, type PostgresJsDatabase } from 'drizzle-orm/postgres-js';
import * as postgres from 'postgres';

import * as schema from '@/database/schema';

const DATABASE_URL = process.env.REVIEWS_DATABASE_URL;
const describeWithDatabase = DATABASE_URL ? describe : describe.skip;
const MIGRATION = readFileSync(
  join(__dirname, '../../drizzle_v2/0075_catalog_fixes.sql'),
  'utf8',
).split('--> statement-breakpoint');

type NewFix = typeof schema.catalogFixes.$inferInsert;
type NewOverride = typeof schema.catalogOverrides.$inferInsert;

const constraintOf = async (write: PromiseLike<unknown>): Promise<string | undefined> => {
  try {
    await write;
    return undefined;
  } catch (error) {
    const cause = (error as { cause?: unknown }).cause ?? error;
    return (cause as { constraint_name?: string }).constraint_name ?? String(cause);
  }
};

describeWithDatabase('fixes tables on a migrated database', () => {
  let client: postgres.Sql;
  let db: PostgresJsDatabase<typeof schema>;
  let userId: string;
  let mediaItemId: string;

  const addUser = async (): Promise<string> => {
    const id = randomUUID();
    await client`insert into users (id, email, username)
      values (${id}, ${`${id}@example.test`}, ${`fixes_${id}`})`;
    return id;
  };

  const titleFix = (over: Partial<NewFix> = {}): NewFix => ({
    submissionId: randomUUID(),
    clientKey: randomUUID(),
    authorId: userId,
    entityKind: 'media',
    mediaItemId,
    targetKey: `m:${mediaItemId}`,
    field: 'media.title',
    op: 'set',
    proposedValue: 'Наша назва',
    baseOrigin: 'source',
    state: 'pending',
    reviewMode: 'pre',
    ...over,
  });

  const titleOverride = (over: Partial<NewOverride> = {}): NewOverride => ({
    entityKind: 'media',
    mediaItemId,
    targetKey: `m:${mediaItemId}`,
    field: 'media.title',
    op: 'set',
    value: 'Наша назва',
    onSourceChange: 'keep_ours',
    state: 'active',
    ...over,
  });

  const addFix = (over?: Partial<NewFix>) =>
    db.insert(schema.catalogFixes).values(titleFix(over)).returning();
  const addOverride = (over?: Partial<NewOverride>) =>
    db.insert(schema.catalogOverrides).values(titleOverride(over)).returning();

  const addRevision = (overrideId: string, seq: number, fixId?: string) =>
    db
      .insert(schema.catalogRevisions)
      .values({
        overrideId,
        seq,
        fixId,
        entityKind: 'media',
        mediaItemId,
        field: 'media.title',
        op: 'set',
        beforeOrigin: 'source',
        valueAfter: 'Наша назва',
        origin: 'direct',
        actorId: userId,
      })
      .returning();

  beforeAll(() => {
    client = postgres(DATABASE_URL as string, { max: 4, onnotice: () => undefined });
    db = drizzle(client, { schema });
  });

  beforeEach(async () => {
    userId = await addUser();
    mediaItemId = randomUUID();
    await client`insert into media_items (id, type, tmdb_id, title, slug)
      values (${mediaItemId}, 'movie', ${Math.floor(Math.random() * 1_000_000_000)}, 'Source', ${`fixes-${mediaItemId}`})`;
  });

  afterEach(async () => {
    await client`delete from media_items where id = ${mediaItemId}`;
    await client`delete from users where id = ${userId}`;
  });

  afterAll(() => client.end());

  it('applies the migration again without changing anything', async () => {
    const [override] = await addOverride();

    await client.begin(async (tx) => {
      for (const statement of MIGRATION) await tx.unsafe(statement);
    });

    const kept = await db
      .select()
      .from(schema.catalogOverrides)
      .where(eq(schema.catalogOverrides.id, override.id));
    expect(kept).toEqual([override]);
  });

  it.each(['1917', 'true', 'null', '"Лапки"', '{"a":1}', '[]', 'Ведмідь\nдругий рядок', '  '])(
    'gives back exactly the text that was stored: %j',
    async (text) => {
      const [fix] = await addFix({ proposedValue: text, baseValue: text });
      const [override] = await addOverride({ value: text, sourceValue: text });

      expect([fix.proposedValue, fix.baseValue]).toEqual([text, text]);
      expect([override.value, override.sourceValue]).toEqual([text, text]);
      const [raw] = await client`select value #>> '{}' as value, jsonb_typeof(value) as type
        from catalog_overrides where id = ${override.id}`;
      expect(raw).toEqual({ value: text, type: 'string' });
    },
  );

  it('stores a missing value as an empty column, not as a json null', async () => {
    const [fix] = await addFix({ proposedValue: null });

    const [raw] =
      await client`select proposed_value is null as empty from catalog_fixes where id = ${fix.id}`;
    expect([fix.proposedValue, raw?.empty]).toEqual([null, true]);
  });

  describe('fixes', () => {
    it('accepts one submission once, whatever happens to it later', async () => {
      const clientKey = randomUUID();
      await addFix({ clientKey, state: 'withdrawn' });

      await expect(constraintOf(addFix({ clientKey }))).resolves.toBe(
        'catalog_fixes_client_key_uniq',
      );
    });

    it('keeps one open fix of a person for a field', async () => {
      await addFix();

      await expect(constraintOf(addFix())).resolves.toBe('catalog_fixes_one_open_per_author_uniq');
      await expect(constraintOf(addFix({ field: 'media.overview' }))).resolves.toBeUndefined();
      await expect(constraintOf(addFix({ state: 'published' }))).resolves.toBeUndefined();
    });

    it('lets only one of two parallel fixes through', async () => {
      const results = await Promise.all([constraintOf(addFix()), constraintOf(addFix())]);

      expect(results.filter((result) => result === undefined)).toHaveLength(1);
    });

    it.each<[string, Partial<NewFix>]>([
      ['a title with a season', { seasonNumber: 1 }],
      ['an episode without a number', { entityKind: 'episode', seasonNumber: 1 }],
      ['an episode without a season', { entityKind: 'episode', episodeNumber: 1 }],
      ['a target without a title', { mediaItemId: null }],
    ])('refuses %s', async (_, over) => {
      await expect(constraintOf(addFix(over))).resolves.toBe('catalog_fixes_target_check');
    });

    it('accepts an episode of the specials season', async () => {
      const special = { entityKind: 'episode', seasonNumber: 0, episodeNumber: 1 } as const;

      await expect(constraintOf(addFix(special))).resolves.toBeUndefined();
    });

    it('refuses an unknown state', async () => {
      const state = 'lost' as NewFix['state'];

      await expect(constraintOf(addFix({ state }))).resolves.toBe('catalog_fixes_state_check');
    });
  });

  describe('overrides', () => {
    it('keeps one value on a place and lets hidden ones wait beside it', async () => {
      await addOverride();

      await expect(constraintOf(addOverride())).resolves.toBe('catalog_overrides_placed_uniq');
      await expect(constraintOf(addOverride({ state: 'released', value: null }))).resolves.toBe(
        'catalog_overrides_placed_uniq',
      );
      await expect(constraintOf(addOverride({ state: 'detached' }))).resolves.toBeUndefined();
      await expect(
        constraintOf(addOverride({ state: 'archived', value: null })),
      ).resolves.toBeUndefined();
    });

    it.each<[string, Partial<NewOverride>]>([
      ['an active value without text', { state: 'active', value: null }],
      ['a hidden value without text', { state: 'detached', value: null }],
      ['a released value with text', { state: 'released' }],
      ['an archived value with text', { state: 'archived' }],
    ])('refuses %s', async (_, over) => {
      await expect(constraintOf(addOverride(over))).resolves.toBe('catalog_overrides_value_check');
    });
  });

  describe('revisions', () => {
    it('refuses two changes with the same number', async () => {
      const [override] = await addOverride();
      await addRevision(override.id, 1);

      await expect(constraintOf(addRevision(override.id, 1))).resolves.toBe(
        'catalog_revisions_override_seq_uniq',
      );
    });

    it('stay when the account of the person is deleted, only without the person', async () => {
      const [fix] = await addFix({ state: 'published', decidedBy: userId });
      const [override] = await addOverride({ creditUserId: userId });
      const [revision] = await addRevision(override.id, 1, fix.id);

      await client`delete from users where id = ${userId}`;

      const [kept] = await db
        .select()
        .from(schema.catalogRevisions)
        .where(eq(schema.catalogRevisions.id, revision.id));
      const [value] = await db
        .select()
        .from(schema.catalogOverrides)
        .where(eq(schema.catalogOverrides.id, override.id));
      expect([kept.actorId, kept.fixId, kept.valueAfter]).toEqual([null, fix.id, 'Наша назва']);
      expect([value.creditUserId, value.value]).toEqual([null, 'Наша назва']);
    });

    it('go away together with the title', async () => {
      const [fix] = await addFix();
      const [override] = await addOverride();
      await addRevision(override.id, 1, fix.id);

      await client`delete from media_items where id = ${mediaItemId}`;

      const [left] = await client`select
        (select count(*)::int from catalog_fixes where media_item_id = ${mediaItemId}) as fixes,
        (select count(*)::int from catalog_overrides where media_item_id = ${mediaItemId}) as overrides,
        (select count(*)::int from catalog_revisions where media_item_id = ${mediaItemId}) as revisions`;
      expect(left).toEqual({ fixes: 0, overrides: 0, revisions: 0 });
    });
  });

  describe('moderation', () => {
    it('keeps one open case for a subject and allows a new one after it is closed', async () => {
      const subjectId = randomUUID();
      const open = () =>
        db.insert(schema.moderationCases).values({ kind: 'fix', subjectId, status: 'open' });
      await open();

      await expect(constraintOf(open())).resolves.toBe('moderation_cases_one_open_uniq');
      await db
        .update(schema.moderationCases)
        .set({ status: 'closed' })
        .where(eq(schema.moderationCases.subjectId, subjectId));
      await expect(constraintOf(open())).resolves.toBeUndefined();
      await client`delete from moderation_cases where subject_id = ${subjectId}`;
    });

    it('accepts one appeal against one decision', async () => {
      const subjectId = randomUUID();
      const appeal = (decisionSeq: number) =>
        db
          .insert(schema.moderationAppeals)
          .values({ subjectKind: 'fix', subjectId, decisionSeq, body: 'Чому?', state: 'open' });
      await appeal(1);

      await expect(constraintOf(appeal(1))).resolves.toBe('moderation_appeals_once_uniq');
      await expect(constraintOf(appeal(2))).resolves.toBeUndefined();
      await client`delete from moderation_appeals where subject_id = ${subjectId}`;
    });
  });

  describe('notifications', () => {
    it('tell about a decision on a title once and may have no title', async () => {
      const notify = (payload: object, media: string | null) =>
        client`insert into user_notifications (user_id, media_item_id, trigger, payload)
          values (${userId}, ${media}, 'moderation', ${JSON.stringify(payload)}::text::jsonb)`;
      const decision = { event: 'fix_published', fixId: randomUUID(), decisionSeq: 1 };
      await notify(decision, mediaItemId);

      await expect(constraintOf(notify(decision, mediaItemId))).resolves.toBe(
        'user_notifications_dedup_idx',
      );
      await expect(
        constraintOf(notify({ ...decision, decisionSeq: 2 }, null)),
      ).resolves.toBeUndefined();
    });

    it('cannot be subscribed to', async () => {
      const subscribe = client`insert into user_subscriptions (user_id, media_item_id, trigger)
        values (${userId}, ${mediaItemId}, 'moderation')`;

      await expect(constraintOf(subscribe)).resolves.toBe(
        'user_subscriptions_subscribable_trigger_check',
      );
    });

    it('about fixes are on for everybody until turned off', async () => {
      const [user] = await client`select notify_fixes from users where id = ${userId}`;

      expect(user?.notify_fixes).toBe(true);
    });
  });
});
