import { randomUUID } from 'node:crypto';

import { drizzle } from 'drizzle-orm/postgres-js';
import * as postgres from 'postgres';

import * as schema from '@/database/schema';
import { CatalogSitemapService } from '@/modules/catalog/application/services/catalog-sitemap.service';
import { DrizzleSitemapRepository } from '@/modules/catalog/infrastructure/repositories/drizzle-sitemap.repository';

const DATABASE_URL = process.env.REVIEWS_DATABASE_URL;
const describeWithDatabase = DATABASE_URL ? describe : describe.skip;
const NOW = new Date('2026-12-26T15:00:00.000Z');

interface TitleFacts {
  type?: 'movie' | 'show';
  title?: string;
  overview?: string | null;
  voteCount?: number | null;
  releaseDate?: string | null;
  status?: 'ready' | 'importing';
  deletedAt?: string | null;
}

describeWithDatabase('sitemap eligibility on a migrated database', () => {
  let client: postgres.Sql;
  let sitemap: CatalogSitemapService;
  let titles: string[];

  async function addTitle({
    type = 'movie',
    title = 'Forgotten Reel',
    overview = null,
    voteCount = 0,
    releaseDate = '2015-05-01',
    status = 'ready',
    deletedAt = null,
  }: TitleFacts): Promise<string> {
    const id = randomUUID();
    const slug = `sitemap-${id}`;
    titles.push(id);
    await client`insert into media_items
      (id, type, tmdb_id, title, slug, overview, vote_count, release_date, ingestion_status, deleted_at)
      values (${id}, ${type}, ${Math.floor(Math.random() * 1_000_000_000)}, ${title}, ${slug},
        ${overview}, ${voteCount}, ${releaseDate}::text::timestamp, ${status},
        ${deletedAt}::text::timestamp)`;
    if (type === 'movie') await client`insert into movies (media_item_id) values (${id})`;
    return slug;
  }

  async function isListed(facts: TitleFacts): Promise<boolean> {
    const slug = await addTitle(facts);
    const items =
      facts.type === 'show'
        ? await sitemap.getShowSitemapItems()
        : await sitemap.getMovieSitemapItems();
    return items.some((item) => item.slug === slug);
  }

  beforeAll(() => {
    client = postgres(DATABASE_URL as string, { max: 1 });
    sitemap = new CatalogSitemapService(new DrizzleSitemapRepository(drizzle(client, { schema })), {
      now: () => NOW,
    });
  });

  beforeEach(() => {
    titles = [];
  });

  afterEach(async () => {
    await client`delete from media_items where id in ${client(titles)}`;
  });

  afterAll(async () => {
    await client.end({ timeout: 2 });
  });

  describe.each(['movie', 'show'] as const)('a %s', (type) => {
    it.each<[string, TitleFacts]>([
      ['has an overview', { overview: 'A lost film is found.' }],
      ['has a Cyrillic title', { title: 'Їжак' }],
      ['has ten votes', { voteCount: 10 }],
      ['came out last week with no votes', { releaseDate: '2026-12-19' }],
      ['came out 90 days ago', { releaseDate: '2026-09-27' }],
    ])('is listed when it only %s', async (_reason, facts) => {
      await expect(isListed({ type, ...facts })).resolves.toBe(true);
    });

    it.each<[string, TitleFacts]>([
      ['is old, unrated, untranslated and has no overview', {}],
      ['has a blank overview', { overview: ' \n\t' }],
      ['has nine votes', { voteCount: 9 }],
      ['has no vote count or release date', { voteCount: null, releaseDate: null }],
      ['came out 91 days ago', { releaseDate: '2026-09-26' }],
      ['is still importing', { overview: 'Ready soon.', status: 'importing' }],
      ['is deleted', { overview: 'Gone.', deletedAt: '2026-01-01' }],
    ])('is left out when it %s', async (_reason, facts) => {
      await expect(isListed({ type, ...facts })).resolves.toBe(false);
    });
  });

  it('keeps announced shows but not unreleased movies', async () => {
    const announced = { overview: 'Coming soon.', releaseDate: '2027-03-01' };

    await expect(isListed({ type: 'show', releaseDate: '2027-03-01' })).resolves.toBe(true);
    await expect(isListed({ type: 'movie', ...announced })).resolves.toBe(false);
  });
});
