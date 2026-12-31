import { randomInt, randomUUID } from 'node:crypto';

import { drizzle } from 'drizzle-orm/postgres-js';
import * as postgres from 'postgres';

import { MediaType } from '@/common/enums/media-type.enum';
import * as schema from '@/database/schema';
import { CREDIT_GROUP } from '@/modules/people/domain/constants/credit-group';
import { PERSON_CREDITS_SORT } from '@/modules/people/domain/constants/person-page.constants';
import { computeGroupProgress } from '@/modules/people/domain/policies/person-progress.policy';
import { personCreditKeyOf } from '@/modules/people/domain/utils/person-credit-key';
import { PersonCreditsQuery } from '@/modules/people/infrastructure/queries/person-credits.query';
import { PersonCatalogFactsQuery } from '@/modules/people/infrastructure/queries/person-catalog-facts.query';
import { DrizzlePersonLibraryRepository } from '@/modules/people/infrastructure/repositories/drizzle-person-library.repository';

const DATABASE_URL = process.env.REVIEWS_DATABASE_URL;
const describeWithDatabase = DATABASE_URL ? describe : describe.skip;

const TODAY = '2026-12-20';
const RELEASED = '2020-01-01';
const MAX_TMDB_ID = 1_000_000_000;

describeWithDatabase('seen titles of a person on a migrated database', () => {
  let client: postgres.Sql;
  let library: DrizzlePersonLibraryRepository;
  let facts: PersonCatalogFactsQuery;
  let credits: PersonCreditsQuery;
  let userId: string;
  let personId: string;
  let personTmdbId: number;
  let showId: string;
  let showTmdbId: number;

  const setState = (state: string, ownerId = userId) =>
    client`insert into user_media_state (user_id, media_item_id, state)
      values (${ownerId}, ${showId}, ${state})
      on conflict (user_id, media_item_id) do update set state = excluded.state`;

  const addRewatch = (status: string, ownerId = userId) =>
    client`insert into user_viewings (user_id, media_item_id, is_rewatch, status, watched_at)
      values (${ownerId}, ${showId}, true, ${status}, ${status === 'finished' ? RELEASED : null})`;

  const addUser = async (): Promise<string> => {
    const id = randomUUID();
    await client`insert into users (id, email, username, password_hash)
      values (${id}, ${`${id}@example.com`}, ${id.slice(0, 20)}, 'unused')`;
    return id;
  };

  async function actingProgress() {
    const [progress] = computeGroupProgress(await library.findCredits(userId, personId), TODAY);
    return { seen: progress.seen, inProgress: progress.inProgress };
  }

  async function seenInSummary() {
    const summaries = await library.findSummaries(userId, [personTmdbId], TODAY);
    return summaries.get(personTmdbId)?.totals.seen;
  }

  async function stateInFacts() {
    const key = { mediaType: MediaType.SHOW, titleTmdbId: showTmdbId };
    return (await facts.findLibraryTitles([key], userId)).get(personCreditKeyOf(key))?.state;
  }

  beforeAll(() => {
    client = postgres(DATABASE_URL as string, { max: 2, onnotice: () => undefined });
    const db = drizzle(client, { schema });
    library = new DrizzlePersonLibraryRepository(db);
    credits = new PersonCreditsQuery(db);
    facts = new PersonCatalogFactsQuery(db);
  });

  beforeEach(async () => {
    userId = await addUser();
    personId = randomUUID();
    personTmdbId = randomInt(MAX_TMDB_ID);
    showId = randomUUID();
    showTmdbId = randomInt(MAX_TMDB_ID);
    await client`insert into media_items (id, type, tmdb_id, title, slug, ingestion_status)
      values (${showId}, 'show', ${showTmdbId}, 'Again', ${`again-${showId}`}, 'ready')`;
    await client`insert into people (id, tmdb_id, name) values (${personId}, ${personTmdbId}, 'Actor')`;
    await client`insert into person_credits
      (person_id, media_type, title_tmdb_id, credit_groups, title, release_date, episode_count)
      values (${personId}, 'show', ${showTmdbId}, ${[CREDIT_GROUP.ACTING]}, 'Again', ${RELEASED}, 10)`;
  });

  afterEach(async () => {
    await client`delete from people where id = ${personId}`;
    await client`delete from media_items where id = ${showId}`;
    await client`delete from users where id = ${userId}`;
  });

  afterAll(async () => {
    await client.end();
  });

  it('shows the poster of the catalog, and its own one until the catalog has any', async () => {
    const filter = {
      group: CREDIT_GROUP.ACTING,
      upcoming: false,
      sort: PERSON_CREDITS_SORT.NEWEST,
      limit: 1,
      offset: 0,
    } as const;
    const posterOf = async () =>
      (await credits.execute(personId, filter, TODAY)).items[0].credit.posterPath;
    await client`update person_credits set poster_path = '/credit.jpg' where person_id = ${personId}`;
    expect(await posterOf()).toBe('/credit.jpg');

    await client`update media_items set poster_path = '/ours.jpg' where id = ${showId}`;
    expect(await posterOf()).toBe('/ours.jpg');
  });

  it('keeps a show seen while it is being watched again', async () => {
    await setState('watching');
    await addRewatch('active');

    expect(await actingProgress()).toEqual({ seen: 1, inProgress: 0 });
    expect(await seenInSummary()).toBe(1);
    expect(await stateInFacts()).toBe('completed');
  });

  it.each(['stopped', 'finished'])(
    'counts a show with a new episode as in progress after a %s rewatch',
    async (status) => {
      await setState('watching');
      await addRewatch(status);

      expect(await actingProgress()).toEqual({ seen: 0, inProgress: 1 });
      expect(await seenInSummary()).toBe(0);
      expect(await stateInFacts()).toBe('watching');
    },
  );

  it('ignores a rewatch of another person', async () => {
    const otherId = await addUser();
    await setState('watching');
    await setState('watching', otherId);
    await addRewatch('active', otherId);

    expect(await actingProgress()).toEqual({ seen: 0, inProgress: 1 });
    expect(await seenInSummary()).toBe(0);
    await client`delete from users where id = ${otherId}`;
  });

  it('counts nothing for a title that is not in the library', async () => {
    expect(await actingProgress()).toEqual({ seen: 0, inProgress: 0 });
    expect(await seenInSummary()).toBe(0);
    expect(await stateInFacts()).toBeNull();
  });
});
