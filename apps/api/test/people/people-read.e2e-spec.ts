import { Global, Module } from '@nestjs/common';
import { type NestFastifyApplication } from '@nestjs/platform-fastify';
import * as request from 'supertest';

import { MediaType } from '../../src/common/enums/media-type.enum';
import { VISITOR_KIND } from '../../src/common/enums/visitor-kind.enum';
import { INTERNAL_API_HEADER } from '../../src/common/request/internal-request';
import {
  CLIENT_IP_HEADER,
  VISITOR_KIND_HEADER,
} from '../../src/common/request/request-visitor.resolver';
import { UNKNOWN_VISITOR } from '../../src/common/types/visitor.types';
import { PERSON_DOCUMENT_REPOSITORY } from '../../src/modules/people/domain/repositories/person-document.repository.interface';
import { InMemoryPersonDocumentRepository } from '../../src/modules/people/testing/person-document-fakes.testing';
import { DATABASE_CONNECTION } from '../../src/database/database.module';
import { CLOCK_PORT } from '../../src/modules/shared/clock';
import { PERSON_ENRICHMENT_PORT } from '../../src/modules/people/domain/ports/person-enrichment.port';
import { PERSON_READ_REPOSITORY } from '../../src/modules/people/domain/repositories/person-read.repository.interface';
import { TITLE_CREDITS_REPOSITORY } from '../../src/modules/people/domain/repositories/title-credits.repository.interface';
import { PeopleModule } from '../../src/modules/people/people.module';
import { createE2eApp, createE2eTestingModule } from '../support/e2e-testing-module';

import { buildCredit, buildPerson, InMemoryPersonReadRepository } from './_fakes';

const NOW = new Date('2026-12-09T12:00:00.000Z');
const INTERNAL_SECRET = 'people-read-e2e-internal-secret';
const CRAWLER_IP = '35.209.221.99';
const PEOPLE_BASE = '/api/people';
const BRAD = 287;
const BROSNAN = 517;
const BROSNAN_ARTICLE_URL =
  'https://uk.wikipedia.org/wiki/%D0%9F%D1%96%D1%80%D1%81_%D0%91%D1%80%D0%BE%D1%81%D0%BD%D0%B0%D0%BD';
const STUB = 950;
const AGREEMENT = 960;

const EMPTY_STATS = { qualityScore: null };

const NO_EXTERNAL_RATINGS = { imdb: null, rottenTomatoes: null };

const refreshForView = jest.fn(async (person: unknown) => person);

@Global()
@Module({
  providers: [
    { provide: PERSON_ENRICHMENT_PORT, useValue: { refreshForView } },
    { provide: DATABASE_CONNECTION, useValue: {} },
  ],
  exports: [PERSON_ENRICHMENT_PORT, DATABASE_CONNECTION],
})
class FakePeopleDependenciesModule {}

const NEVER_OPENED = { tmdbId: 4242, name: 'Never Opened', profilePath: '/n.jpg' };

describe('People read API (E2E)', () => {
  let app: NestFastifyApplication;
  let repository: InMemoryPersonReadRepository;

  const get = (path: string) => request(app.getHttpServer()).get(`${PEOPLE_BASE}${path}`);
  const titles = (items: Array<{ title: string }>) => items.map((item) => item.title);
  const creditsOf = async (query: string) =>
    (await get(`/${BRAD}/credits?${query}`).expect(200)).body.data;

  beforeAll(async () => {
    repository = new InMemoryPersonReadRepository();
    const moduleFixture = await createE2eTestingModule(
      { imports: [FakePeopleDependenciesModule, PeopleModule] },
      [() => ({ INTERNAL_API_SECRET: INTERNAL_SECRET })],
    )
      .overrideProvider(PERSON_ENRICHMENT_PORT)
      .useValue({ refreshForView })
      .overrideProvider(PERSON_DOCUMENT_REPOSITORY)
      .useValue(new InMemoryPersonDocumentRepository())
      .overrideProvider(PERSON_READ_REPOSITORY)
      .useValue(repository)
      .overrideProvider(CLOCK_PORT)
      .useValue({ now: () => NOW })
      .overrideProvider(TITLE_CREDITS_REPOSITORY)
      .useValue({
        findCreditedIdentity: (tmdbId: number) =>
          Promise.resolve(tmdbId === NEVER_OPENED.tmdbId ? NEVER_OPENED : null),
      })
      .compile();
    app = await createE2eApp(moduleFixture);

    const credits = [
      buildCredit(1, {
        title: 'Linked movie',
        releaseDate: '2015-05-01',
        voteCount: 100,
        knownForRank: 2,
      }),
      buildCredit(2, {
        title: 'Unlinked movie',
        releaseDate: '2015-08-01',
        voteCount: 300,
        knownForRank: 1,
      }),
      buildCredit(3, {
        mediaType: MediaType.SHOW,
        title: 'Linked show',
        releaseDate: '2021-01-01',
        voteCount: 50,
        creditGroups: ['acting', 'creator'],
        episodeCount: 8,
      }),
      buildCredit(4, {
        title: 'Undated baseline',
        releaseDate: null,
        isBaseline: true,
        voteCount: 9999,
      }),
      buildCredit(5, { title: 'Undated new', releaseDate: null, isBaseline: false }),
      buildCredit(6, { title: 'Future movie', releaseDate: '2027-03-01' }),
      buildCredit(7, {
        title: 'Directed movie',
        releaseDate: '2019-03-01',
        creditGroups: ['directing'],
      }),
      buildCredit(8, { title: 'Same day A', releaseDate: '2010-01-01', voteCount: 5 }),
      buildCredit(9, { title: 'Same day B', releaseDate: '2010-01-01', voteCount: 5 }),
      buildCredit(10, { title: 'Old movie', releaseDate: '1999-10-15', voteCount: 20 }),
    ];
    repository.seedPerson(buildPerson({ id: 'brad' }), credits);
    repository.seedLinkedTitle(MediaType.MOVIE, 1, {
      status: 'Released',
      media: {
        id: '11111111-1111-4111-8111-111111111111',
        slug: 'linked-movie',
        stats: { qualityScore: 70 },
        externalRatings: { imdb: 8.8, rottenTomatoes: 79 },
      },
    });
    repository.seedLinkedTitle(MediaType.SHOW, 3, {
      status: 'Returning Series',
      media: {
        id: '22222222-2222-4222-8222-222222222222',
        slug: 'linked-show',
        stats: { qualityScore: 50 },
        externalRatings: NO_EXTERNAL_RATINGS,
      },
    });
    repository.seedLinkedTitle(MediaType.MOVIE, 8, {
      status: 'Released',
      media: {
        id: 'm-8',
        slug: 'same-day-a',
        stats: EMPTY_STATS,
        externalRatings: NO_EXTERNAL_RATINGS,
      },
    });

    const manyCredits = Array.from({ length: 30 }, (_, index) =>
      buildCredit(1000 + index, {
        title: `Bulk ${index}`,
        releaseDate: `2000-01-${String((index % 28) + 1).padStart(2, '0')}`,
      }),
    );
    repository.seedPerson(
      buildPerson({ id: 'prolific', tmdbId: 500, name: 'Prolific Person' }),
      manyCredits,
    );
    repository.seedPerson(buildPerson({ id: 'empty', tmdbId: 600, name: 'No Credits' }), []);
    repository.seedPerson(
      buildPerson({ id: 'stub', tmdbId: STUB, name: 'Stub Person', detailsSyncedAt: null }),
      [],
    );
    repository.seedPerson(
      buildPerson({ id: 'sound', tmdbId: 700, name: 'Sound Person', knownForDepartment: 'Sound' }),
      [
        buildCredit(1, { creditGroups: ['writing'], releaseDate: '2001-01-01' }),
        buildCredit(2, { creditGroups: ['writing'], releaseDate: '2002-01-01' }),
        buildCredit(3, { creditGroups: ['directing'], releaseDate: '2003-01-01' }),
      ],
    );
    repository.seedPerson(buildPerson({ id: 'agreement', tmdbId: AGREEMENT, name: 'Agreement' }), [
      buildCredit(21, { title: 'Releases today', releaseDate: '2026-12-09' }),
      buildCredit(22, { title: 'Releases tomorrow', releaseDate: '2026-12-10' }),
      buildCredit(23, { title: 'Undated baseline', releaseDate: null, isBaseline: true }),
      buildCredit(24, { title: 'Undated new', releaseDate: null, isBaseline: false }),
      buildCredit(25, { title: 'Undated pre-release', releaseDate: null, isBaseline: true }),
      buildCredit(26, { title: 'Undated released', releaseDate: null, isBaseline: true }),
    ]);
    repository.seedLinkedTitle(MediaType.MOVIE, 25, {
      status: 'In Production',
      media: {
        id: 'm-25',
        slug: 'pre-release',
        stats: EMPTY_STATS,
        externalRatings: NO_EXTERNAL_RATINGS,
      },
    });
    repository.seedLinkedTitle(MediaType.MOVIE, 26, {
      status: 'Released',
      media: {
        id: 'm-26',
        slug: 'released',
        stats: EMPTY_STATS,
        externalRatings: NO_EXTERNAL_RATINGS,
      },
    });
    repository.seedPerson(
      buildPerson({ id: 'adult', tmdbId: 900, name: 'Adult Person', isAdult: true }),
      [buildCredit(1, { releaseDate: '2001-01-01' })],
    );
    repository.seedPerson(
      buildPerson({ id: 'cyrillic', tmdbId: 800, name: 'Іван Франко', biography: null }),
      [],
    );
    repository.seedPerson(
      buildPerson({
        id: 'brosnan',
        tmdbId: BROSNAN,
        name: 'Pierce Brosnan',
        biography: 'Пірс Броснан — ірландський актор та продюсер.',
        biographyLanguage: 'uk',
        biographySource: 'wikipedia',
        biographySourceUrl: BROSNAN_ARTICLE_URL,
      }),
      [],
    );
  });

  afterAll(async () => {
    await app.close();
  });

  beforeEach(() => {
    refreshForView.mockClear();
  });

  describe('GET /people/:tmdbId', () => {
    it('returns the profile with a derived slug and profile image', async () => {
      const res = await get(`/${BRAD}`).expect(200);

      expect(res.body.data).toMatchObject({
        tmdbId: BRAD,
        slug: 'brad-pitt',
        name: 'Brad Pitt',
        biography: 'Біографія',
        biographyLanguage: 'uk',
        biographySource: 'tmdb',
        biographySourceUrl: null,
        birthday: '1963-12-18',
        deathday: null,
        placeOfBirth: 'Shawnee, Oklahoma, USA',
        knownForDepartment: 'Acting',
      });
      expect(res.body.data.profile.small).toContain('/w185/face.jpg');
      expect(res.body.data).not.toHaveProperty('imdbId');
      expect(res.body.data).not.toHaveProperty('id');
    });

    it('transliterates a Ukrainian name into the slug', async () => {
      const res = await get('/800').expect(200);

      expect(res.body.data.slug).toBe('ivan-franko');
      expect(res.body.data.biography).toBeNull();
      expect(res.body.data.biographyLanguage).toBeNull();
      expect(res.body.data.biographySource).toBeNull();
      expect(res.body.data.biographySourceUrl).toBeNull();
    });

    it('names Ukrainian Wikipedia and links the article of a Wikipedia bio', async () => {
      const res = await get(`/${BROSNAN}`).expect(200);

      expect(res.body.data).toMatchObject({
        biographyLanguage: 'uk',
        biographySource: 'wikipedia',
        biographySourceUrl: BROSNAN_ARTICLE_URL,
      });
    });

    it('lists groups with their counts', async () => {
      const res = await get(`/${BRAD}`).expect(200);

      expect(res.body.data.groups).toEqual([
        { group: 'acting', total: 9, movies: 8, shows: 1, upcoming: 2 },
        { group: 'directing', total: 1, movies: 1, shows: 0, upcoming: 0 },
        { group: 'creator', total: 1, movies: 0, shows: 1, upcoming: 0 },
      ]);
      expect(res.body.data.defaultGroup).toBe('acting');
    });

    it('puts the default group credits newest first with undated credits last', async () => {
      const res = await get(`/${BRAD}`).expect(200);

      expect(titles(res.body.data.credits)).toEqual([
        'Future movie',
        'Linked show',
        'Unlinked movie',
        'Linked movie',
        'Same day A',
        'Same day B',
        'Old movie',
        'Undated baseline',
        'Undated new',
      ]);
      expect(res.body.data.hasMore).toBe(false);
    });

    it('shows coming up: future dated first, then undated that are not in the baseline', async () => {
      const res = await get(`/${BRAD}`).expect(200);

      expect(titles(res.body.data.comingUp)).toEqual(['Future movie', 'Undated new']);
      expect(
        res.body.data.comingUp.every((credit: { isUpcoming: boolean }) => credit.isUpcoming),
      ).toBe(true);
    });

    it('counts a title releasing today as released and an undated credit of a pre-release title as coming up', async () => {
      const res = await get(`/${AGREEMENT}`).expect(200);

      expect(titles(res.body.data.comingUp)).toEqual([
        'Releases tomorrow',
        'Undated new',
        'Undated pre-release',
      ]);
      expect(res.body.data.groups[0].upcoming).toBe(3);
    });

    it('shows known for by rank', async () => {
      const res = await get(`/${BRAD}`).expect(200);

      expect(titles(res.body.data.knownFor)).toEqual(['Unlinked movie', 'Linked movie']);
    });

    it('links a credit to the catalog title and leaves the others unlinked', async () => {
      const res = await get(`/${BRAD}`).expect(200);
      const byTitle = Object.fromEntries(
        res.body.data.credits.map((credit: { title: string }) => [credit.title, credit]),
      );

      expect(byTitle['Linked movie'].media).toEqual({
        id: '11111111-1111-4111-8111-111111111111',
        slug: 'linked-movie',
        stats: { qualityScore: 70 },
        externalRatings: { imdb: 8.8, rottenTomatoes: 79 },
      });
      expect(byTitle['Linked movie'].status).toBe('Released');
      expect(byTitle['Linked show'].status).toBe('Returning Series');
      expect(byTitle['Unlinked movie'].media).toBeNull();
      expect(byTitle['Unlinked movie'].status).toBeNull();
    });

    it('returns 24 credits and hasMore for a long filmography', async () => {
      const res = await get('/500').expect(200);

      expect(res.body.data.credits).toHaveLength(24);
      expect(res.body.data.hasMore).toBe(true);
      expect(res.body.data.groups[0]).toMatchObject({ group: 'acting', total: 30 });
    });

    it('falls back to the largest group when the department has no credit group', async () => {
      const res = await get('/700').expect(200);

      expect(res.body.data.defaultGroup).toBe('writing');
      expect(titles(res.body.data.credits)).toEqual(['Title 2', 'Title 1']);
    });

    it('returns an empty page for a person with no credits', async () => {
      const res = await get('/600').expect(200);

      expect(res.body.data).toMatchObject({
        groups: [],
        defaultGroup: null,
        credits: [],
        comingUp: [],
        knownFor: [],
        hasMore: false,
      });
    });

    it('refreshes the person once per view', async () => {
      await get(`/${BRAD}`).expect(200);

      expect(refreshForView).toHaveBeenCalledTimes(1);
      expect(refreshForView).toHaveBeenCalledWith(
        expect.objectContaining({ id: 'brad' }),
        UNKNOWN_VISITOR,
      );
    });

    it('passes the visitor kind the storefront server vouches for', async () => {
      await get(`/${BRAD}`)
        .set(INTERNAL_API_HEADER, INTERNAL_SECRET)
        .set(VISITOR_KIND_HEADER, VISITOR_KIND.AI_TRAINING)
        .set(CLIENT_IP_HEADER, CRAWLER_IP)
        .expect(200);

      expect(refreshForView).toHaveBeenCalledWith(expect.anything(), {
        kind: VISITOR_KIND.AI_TRAINING,
        clientIp: CRAWLER_IP,
      });
    });

    it('keeps the page of a visitor that gets the stored page only out of shared caches', async () => {
      const res = await get(`/${BRAD}`)
        .set(INTERNAL_API_HEADER, INTERNAL_SECRET)
        .set(VISITOR_KIND_HEADER, VISITOR_KIND.OTHER_BOT)
        .expect(200);

      expect(res.headers['cache-control']).toBe('private, no-store');
    });

    it('treats a visitor kind without the internal secret as a person', async () => {
      await get(`/${BRAD}`).set(VISITOR_KIND_HEADER, VISITOR_KIND.AI_TRAINING).expect(200);

      expect(refreshForView).toHaveBeenCalledWith(expect.anything(), UNKNOWN_VISITOR);
    });

    it('treats a visitor kind with a wrong secret as a person', async () => {
      await get(`/${BRAD}`)
        .set(INTERNAL_API_HEADER, 'not-the-secret')
        .set(VISITOR_KIND_HEADER, VISITOR_KIND.OTHER_BOT)
        .expect(200);

      expect(refreshForView).toHaveBeenCalledWith(expect.anything(), UNKNOWN_VISITOR);
    });

    it('is public and cacheable', async () => {
      const res = await get(`/${BRAD}`).expect(200);

      expect(res.headers['cache-control']).toContain('public');
      expect(res.headers['set-cookie']).toBeUndefined();
    });

    it('is cacheable on the credits page too', async () => {
      const res = await get(`/${BRAD}/credits`).expect(200);

      expect(res.headers['cache-control']).toContain('public');
    });

    it('marks a synced person as not a stub and caches it for a minute', async () => {
      const res = await get(`/${BRAD}`).expect(200);

      expect(res.body.data.isStub).toBe(false);
      expect(res.headers['cache-control']).toBe('public, max-age=60, stale-while-revalidate=300');
    });

    it('marks a person whose details never synced as a stub and caches it for ten seconds', async () => {
      const res = await get(`/${STUB}`).expect(200);

      expect(res.body.data).toMatchObject({
        isStub: true,
        credits: [],
        groups: [],
        hasMore: false,
      });
      expect(res.headers['cache-control']).toBe('public, max-age=10');
    });

    it('stops being a stub once the refresh synced the details', async () => {
      refreshForView.mockImplementationOnce(async (person: unknown) => ({
        ...(person as object),
        detailsSyncedAt: new Date('2026-12-09T11:59:00.000Z'),
      }));

      const res = await get(`/${STUB}`).expect(200);

      expect(res.body.data.isStub).toBe(false);
      expect(res.headers['cache-control']).toContain('max-age=60');
    });

    it('caches the credits of a stub for ten seconds too', async () => {
      const res = await get(`/${STUB}/credits`).expect(200);

      expect(res.headers['cache-control']).toBe('public, max-age=10');
    });

    it('answers the credits with data and pagination meta', async () => {
      const res = await get(`/${BRAD}/credits?sort=oldest&limit=4&offset=4`).expect(200);

      expect(res.body.data.group).toBe('acting');
      expect(res.body.data.data).toHaveLength(4);
      expect(res.body.data.meta).toEqual({ count: 4, limit: 4, offset: 4, hasMore: true });
      expect(res.body.data.items).toBeUndefined();
      expect(res.body.data.hasMore).toBeUndefined();
    });

    it('is not cacheable when the response is an error', async () => {
      expect((await get('/999999').expect(404)).headers['cache-control']).toBeUndefined();
      expect((await get('/abc').expect(400)).headers['cache-control']).toBeUndefined();
      expect(
        (await get(`/${BRAD}/credits?limit=99`).expect(400)).headers['cache-control'],
      ).toBeUndefined();
    });

    it('still serves the page when the refresh fails', async () => {
      refreshForView.mockRejectedValueOnce(new Error('TMDB down'));

      const res = await get(`/${BRAD}`).expect(200);

      expect(res.body.data.name).toBe('Brad Pitt');
    });

    it('returns 404 PERSON_NOT_FOUND for an unknown id without refreshing', async () => {
      const res = await get('/999999').expect(404);

      expect(res.body).toMatchObject({
        success: false,
        error: { code: 'PERSON_NOT_FOUND' },
      });
      expect(refreshForView).not.toHaveBeenCalled();
    });

    it('serves a credited person without a row as a filling page with the credit name and photo', async () => {
      const res = await get(`/${NEVER_OPENED.tmdbId}`).expect(200);

      expect(res.body.data).toMatchObject({
        tmdbId: NEVER_OPENED.tmdbId,
        name: 'Never Opened',
        slug: 'never-opened',
        isStub: true,
        groups: [],
        credits: [],
        hasMore: false,
      });
      expect(res.headers['cache-control']).toBe('public, max-age=10');
      expect(refreshForView).toHaveBeenCalledWith(
        expect.objectContaining({ tmdbId: NEVER_OPENED.tmdbId, detailsSyncedAt: null }),
        expect.anything(),
      );
    });

    it('returns 404 PERSON_NOT_FOUND for an adult person without refreshing', async () => {
      const res = await get('/900').expect(404);

      expect(res.body).toMatchObject({ success: false, error: { code: 'PERSON_NOT_FOUND' } });
      expect(refreshForView).not.toHaveBeenCalled();
    });

    it('returns 404 when the refresh reveals an adult person', async () => {
      refreshForView.mockResolvedValueOnce(buildPerson({ id: 'brad', isAdult: true }));

      const res = await get(`/${BRAD}`).expect(404);

      expect(res.body.error.code).toBe('PERSON_NOT_FOUND');
    });

    it.each(['abc', '0', '-1', '1.5', '99999999999'])('rejects tmdbId %s with 400', async (id) => {
      await get(`/${id}`).expect(400);
      expect(refreshForView).not.toHaveBeenCalled();
    });
  });

  describe('GET /people/:tmdbId/credits', () => {
    it('defaults to the known-for group, newest first', async () => {
      const data = await creditsOf('');

      expect(data.group).toBe('acting');
      expect(titles(data.data)[0]).toBe('Future movie');
      expect(data.data).toHaveLength(9);
      expect(data.meta.hasMore).toBe(false);
    });

    it('does not refresh the person', async () => {
      await creditsOf('');

      expect(refreshForView).not.toHaveBeenCalled();
    });

    it.each([
      ['directing', ['Directed movie']],
      ['creator', ['Linked show']],
      ['writing', []],
    ])('filters by group %s', async (group, expected) => {
      const data = await creditsOf(`group=${group}`);

      expect(data.group).toBe(group);
      expect(titles(data.data)).toEqual(expected);
    });

    it('filters by media type', async () => {
      expect(titles((await creditsOf('type=show')).data)).toEqual(['Linked show']);
      expect((await creditsOf('type=movie')).data).toHaveLength(8);
    });

    it('filters by decade, treating any year in it alike, and drops undated credits', async () => {
      const tenTen = ['Unlinked movie', 'Linked movie', 'Same day A', 'Same day B'];

      expect(titles((await creditsOf('decade=2010')).data)).toEqual(tenTen);
      expect(titles((await creditsOf('decade=2015')).data)).toEqual(tenTen);
      expect(titles((await creditsOf('decade=2019')).data)).toEqual(tenTen);
      expect(titles((await creditsOf('decade=1990')).data)).toEqual(['Old movie']);
      expect(titles((await creditsOf('decade=2020')).data)).toEqual([
        'Future movie',
        'Linked show',
      ]);
      expect((await creditsOf('decade=2030')).data).toEqual([]);
    });

    it('filters upcoming credits', async () => {
      expect(titles((await creditsOf('upcoming=true')).data)).toEqual([
        'Future movie',
        'Undated new',
      ]);
    });

    it('treats upcoming=false as no filter', async () => {
      expect((await creditsOf('upcoming=false')).data).toHaveLength(9);
    });

    it('combines filters', async () => {
      const data = await creditsOf('type=movie&decade=2010&sort=oldest');

      expect(titles(data.data)).toEqual([
        'Same day A',
        'Same day B',
        'Linked movie',
        'Unlinked movie',
      ]);
    });

    it('sorts oldest first with undated credits last', async () => {
      const data = await creditsOf('sort=oldest');

      expect(titles(data.data)).toEqual([
        'Old movie',
        'Same day A',
        'Same day B',
        'Linked movie',
        'Unlinked movie',
        'Linked show',
        'Future movie',
        'Undated baseline',
        'Undated new',
      ]);
    });

    it('sorts catalog titles by quality score, then the rest by votes, undated credits last', async () => {
      const data = await creditsOf('sort=top');

      expect(titles(data.data).slice(0, 5)).toEqual([
        'Linked movie',
        'Linked show',
        'Same day A',
        'Unlinked movie',
        'Old movie',
      ]);
      expect(titles(data.data).slice(-2)).toEqual(['Undated baseline', 'Undated new']);
    });

    it('pages without gaps or repeats, even when dates tie', async () => {
      const first = await creditsOf('sort=oldest&limit=4&offset=0');
      const second = await creditsOf('sort=oldest&limit=4&offset=4');
      const third = await creditsOf('sort=oldest&limit=4&offset=8');
      const all = await creditsOf('sort=oldest&limit=48');

      expect([first.meta.hasMore, second.meta.hasMore, third.meta.hasMore]).toEqual([
        true,
        true,
        false,
      ]);
      expect(titles([...first.data, ...second.data, ...third.data])).toEqual(titles(all.data));
      expect(new Set(titles(all.data)).size).toBe(all.data.length);
    });

    it('returns an empty page past the end', async () => {
      const data = await creditsOf('offset=100');

      expect(data.data).toEqual([]);
      expect(data.meta.hasMore).toBe(false);
    });

    it('returns an empty page for a person with no credits', async () => {
      const res = await get('/600/credits').expect(200);

      expect(res.body.data).toEqual({
        group: null,
        data: [],
        meta: { count: 0, limit: 24, offset: 0, hasMore: false },
      });
    });

    it('returns 404 for an unknown person', async () => {
      const res = await get('/999999/credits').expect(404);

      expect(res.body.error.code).toBe('PERSON_NOT_FOUND');
    });

    it('returns 404 PERSON_NOT_FOUND for the credits of an adult person', async () => {
      const res = await get('/900/credits').expect(404);

      expect(res.body.error.code).toBe('PERSON_NOT_FOUND');
    });

    it.each([
      'group=producing',
      'type=episode',
      'sort=random',
      'limit=49',
      'limit=0',
      'offset=-1',
      'offset=5001',
      'decade=1500',
      'decade=abc',
      'unknown=1',
    ])('rejects %s with 400', async (query) => {
      await get(`/${BRAD}/credits?${query}`).expect(400);
    });
  });
});
