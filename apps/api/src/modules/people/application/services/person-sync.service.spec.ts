import { MS_PER_MINUTE } from '@/common/constants';
import { utcDateFromDayId } from '@/common/utils/date.util';
import { PERSON_FETCH_MODE } from '@/modules/shared/contracts';
import { type IClockPort } from '@/modules/shared/clock';

import {
  PERSON_INTERACTIVE_SYNC_BUDGET_MS,
  PERSON_SYNC_RETRY_BACKOFF,
} from '@/modules/people/domain/constants/person-sync.constants';
import { PERSON_SYNC_OUTCOME } from '@/modules/people/domain/constants/person-sync-outcome';
import { ExternalApiException } from '@/common/exceptions/external-api.exception';
import { BIOGRAPHY_SOURCE } from '@/modules/people/domain/constants/biography.constants';
import { WikiLookupDeadlineError } from '@/modules/people/domain/errors/wiki-lookup-deadline.error';
import { WIKI_BIOGRAPHY_LOOKUP } from '@/modules/people/domain/ports/wiki-biography.port';
import {
  FakePersonMetadata,
  FakeWikiBiography,
  InMemoryPersonCreditRepository,
  InMemoryPersonRepository,
  personBiographiesOf,
  storedPersonOf,
  tmdbCreditOf,
  tmdbPersonOf,
} from '@/modules/people/testing/people-fakes.testing';
import { personSyncServiceOf } from '@/modules/people/testing/person-document-fakes.testing';
import { workEventHarnessOf } from '@/modules/people/testing/work-event-fakes.testing';

import { type PersonSyncService } from './person-sync.service';

const TMDB_ID = 17419;
const FIRST_DAY = utcDateFromDayId('20261208');
const SECOND_DAY = utcDateFromDayId('20261209');

describe('PersonSyncService', () => {
  let now: Date;
  let metadata: FakePersonMetadata;
  let wikipedia: FakeWikiBiography;
  let people: InMemoryPersonRepository;
  let credits: InMemoryPersonCreditRepository;
  let service: PersonSyncService;

  const clock: IClockPort = { now: () => now };
  const personId = `person-${TMDB_ID}`;

  beforeEach(() => {
    now = FIRST_DAY;
    metadata = new FakePersonMetadata();
    wikipedia = new FakeWikiBiography();
    people = new InMemoryPersonRepository();
    credits = new InMemoryPersonCreditRepository(people);
    service = personSyncServiceOf({
      metadata,
      people,
      credits,
      clock,
      workEvents: workEventHarnessOf(people, credits, clock).service,
      biographies: personBiographiesOf(people, clock, wikipedia),
    });
    people.people.set(TMDB_ID, storedPersonOf({ tmdbId: TMDB_ID }));
  });

  it('makes the first full sync the baseline', async () => {
    metadata.answer(
      TMDB_ID,
      tmdbPersonOf(TMDB_ID, [tmdbCreditOf({ titleTmdbId: 1 }), tmdbCreditOf({ titleTmdbId: 2 })]),
    );

    const result = await service.syncPerson(TMDB_ID, PERSON_FETCH_MODE.BACKGROUND);

    expect(result.outcome).toBe(PERSON_SYNC_OUTCOME.SYNCED);
    expect(result.person).toMatchObject({
      name: 'Real Name',
      detailsSyncedAt: FIRST_DAY,
      creditsSyncedAt: FIRST_DAY,
      baselineAt: FIRST_DAY,
    });
    const stored = await credits.findByPerson(personId);
    expect(stored.map((credit) => [credit.titleTmdbId, credit.isBaseline])).toEqual([
      [1, true],
      [2, true],
    ]);
  });

  it('inserts only the new credit on the next sync, outside the baseline', async () => {
    metadata.answer(TMDB_ID, tmdbPersonOf(TMDB_ID, [tmdbCreditOf({ titleTmdbId: 1 })]));
    await service.syncPerson(TMDB_ID, PERSON_FETCH_MODE.BACKGROUND);
    now = SECOND_DAY;
    metadata.answer(
      TMDB_ID,
      tmdbPersonOf(TMDB_ID, [
        tmdbCreditOf({ titleTmdbId: 1, popularity: 21 }),
        tmdbCreditOf({ titleTmdbId: 3, releaseDate: null }),
      ]),
    );

    const result = await service.syncPerson(TMDB_ID, PERSON_FETCH_MODE.BACKGROUND);

    expect(credits.appliedDiffs.at(-1)).toMatchObject({
      inserts: [expect.objectContaining({ titleTmdbId: 3 })],
      updates: [],
      deletes: [],
    });
    const added = (await credits.findByPerson(personId)).find((c) => c.titleTmdbId === 3);
    expect(added?.isBaseline).toBe(false);
    expect(result.person).toMatchObject({ baselineAt: FIRST_DAY, creditsSyncedAt: SECOND_DAY });
  });

  it('marks a person TMDB answers 404 for as gone and keeps the stored data', async () => {
    people.people.set(
      TMDB_ID,
      storedPersonOf({ tmdbId: TMDB_ID, name: 'Kept', detailsSyncedAt: FIRST_DAY }),
    );
    metadata.answer(TMDB_ID, null);

    const result = await service.syncPerson(TMDB_ID, PERSON_FETCH_MODE.BACKGROUND);

    expect(result.outcome).toBe(PERSON_SYNC_OUTCOME.GONE);
    expect(people.people.get(TMDB_ID)).toMatchObject({
      name: 'Kept',
      detailsSyncedAt: FIRST_DAY,
      tmdbGoneAt: FIRST_DAY,
    });
  });

  it('writes nothing for a 404 on a person it never stored', async () => {
    people.people.clear();
    metadata.answer(TMDB_ID, null);

    const result = await service.syncPerson(TMDB_ID, PERSON_FETCH_MODE.BACKGROUND);

    expect(result).toEqual({ outcome: PERSON_SYNC_OUTCOME.UNKNOWN, person: null });
    expect(people.people.size).toBe(0);
  });

  it('keeps stored data on a failure and schedules a retry with backoff', async () => {
    const synced = storedPersonOf({
      tmdbId: TMDB_ID,
      name: 'Kept',
      biography: 'Stored bio',
      detailsSyncedAt: FIRST_DAY,
      creditsSyncedAt: FIRST_DAY,
      syncFailCount: 1,
    });
    people.people.set(TMDB_ID, synced);
    const rateLimited = new Error('TMDB 429');
    metadata.answer(TMDB_ID, rateLimited);

    await expect(service.syncPerson(TMDB_ID, PERSON_FETCH_MODE.BACKGROUND)).rejects.toBe(
      rateLimited,
    );

    const expectedDelayMinutes = PERSON_SYNC_RETRY_BACKOFF.BASE_MINUTES * 2;
    expect(people.people.get(TMDB_ID)).toEqual({
      ...synced,
      syncFailCount: 2,
      syncRetryAt: new Date(FIRST_DAY.getTime() + expectedDelayMinutes * MS_PER_MINUTE),
    });
    expect(credits.appliedDiffs).toEqual([]);
  });

  it('stores the backoff of a failed first sync on a row built from the credits', async () => {
    people.people.clear();
    const identity = { tmdbId: TMDB_ID, name: 'Never Opened', profilePath: '/n.jpg' };
    service = personSyncServiceOf({
      metadata,
      people,
      credits,
      clock,
      workEvents: workEventHarnessOf(people, credits, clock).service,
      biographies: personBiographiesOf(people, clock, wikipedia),
      creditedIdentities: new Map([[TMDB_ID, identity]]),
    });
    metadata.answer(TMDB_ID, new Error('TMDB 429'));

    await expect(service.syncPerson(TMDB_ID, PERSON_FETCH_MODE.INTERACTIVE)).rejects.toThrow();

    expect(people.people.get(TMDB_ID)).toMatchObject({
      ...identity,
      detailsSyncedAt: null,
      syncFailCount: 1,
      syncRetryAt: new Date(
        FIRST_DAY.getTime() + PERSON_SYNC_RETRY_BACKOFF.BASE_MINUTES * MS_PER_MINUTE,
      ),
    });
  });

  it('marks a credited person without a row as gone on a TMDB 404, so views stop asking', async () => {
    people.people.clear();
    const identity = { tmdbId: TMDB_ID, name: 'Merged Away', profilePath: null };
    service = personSyncServiceOf({
      metadata,
      people,
      credits,
      clock,
      workEvents: workEventHarnessOf(people, credits, clock).service,
      biographies: personBiographiesOf(people, clock, wikipedia),
      creditedIdentities: new Map([[TMDB_ID, identity]]),
    });
    metadata.answer(TMDB_ID, null);

    const result = await service.syncPerson(TMDB_ID, PERSON_FETCH_MODE.INTERACTIVE);

    expect(result.outcome).toBe(PERSON_SYNC_OUTCOME.GONE);
    expect(people.people.get(TMDB_ID)).toMatchObject({ ...identity, tmdbGoneAt: FIRST_DAY });
  });

  it('stores nothing for a failed sync of a person nobody is credited as', async () => {
    people.people.clear();
    metadata.answer(TMDB_ID, new Error('TMDB 429'));

    await expect(service.syncPerson(TMDB_ID, PERSON_FETCH_MODE.INTERACTIVE)).rejects.toThrow();

    expect(people.people.size).toBe(0);
  });

  it('counts one failure per backoff window, however many attempts fail in it', async () => {
    metadata.answer(TMDB_ID, new Error('TMDB 429'));
    for (let attempt = 0; attempt < 3; attempt += 1) {
      await expect(service.syncPerson(TMDB_ID, PERSON_FETCH_MODE.BACKGROUND)).rejects.toThrow();
    }

    expect(people.people.get(TMDB_ID)).toMatchObject({
      syncFailCount: 1,
      syncRetryAt: new Date(
        FIRST_DAY.getTime() + PERSON_SYNC_RETRY_BACKOFF.BASE_MINUTES * MS_PER_MINUTE,
      ),
    });
  });

  it('refuses to apply a diff when the credits were evicted after it was built', async () => {
    metadata.answer(TMDB_ID, tmdbPersonOf(TMDB_ID, [tmdbCreditOf({ titleTmdbId: 1 })]));
    await service.syncPerson(TMDB_ID, PERSON_FETCH_MODE.BACKGROUND);
    now = SECOND_DAY;
    const findByPerson = credits.findByPerson.bind(credits);
    jest.spyOn(credits, 'findByPerson').mockImplementationOnce(async (id) => {
      const stored = await findByPerson(id);
      people.byId(id).creditsSyncedAt = null;
      return stored;
    });

    await expect(service.syncPerson(TMDB_ID, PERSON_FETCH_MODE.BACKGROUND)).rejects.toThrow(
      'changed while the sync was running',
    );
    expect(credits.appliedDiffs).toHaveLength(1);
  });

  it('clears the retry state after a later success', async () => {
    metadata.answer(TMDB_ID, new Error('timeout'));
    await expect(service.syncPerson(TMDB_ID, PERSON_FETCH_MODE.BACKGROUND)).rejects.toThrow();
    metadata.answer(TMDB_ID, tmdbPersonOf(TMDB_ID, []));

    await service.syncPerson(TMDB_ID, PERSON_FETCH_MODE.BACKGROUND);

    expect(people.people.get(TMDB_ID)).toMatchObject({ syncFailCount: 0, syncRetryAt: null });
  });

  describe('Ukrainian biography', () => {
    const WIKIDATA_ID = 'Q81520';
    const ARTICLE_URL = 'https://uk.wikipedia.org/wiki/%D0%9F%D1%96%D1%80%D1%81';
    const UKRAINIAN_INTRO = 'Пірс Броснан — ірландський актор та продюсер.';
    const englishOnly = tmdbPersonOf(TMDB_ID, [], {
      biography: 'Irish actor.',
      biographyLanguage: 'en',
      externalIds: { wikidata: WIKIDATA_ID },
    });

    const storedBiography = () => {
      const { biography, biographyLanguage, biographySource, biographySourceUrl } =
        people.people.get(TMDB_ID)!;
      return { biography, biographyLanguage, biographySource, biographySourceUrl };
    };

    it('stores the Ukrainian Wikipedia intro when TMDB has only English', async () => {
      metadata.answer(TMDB_ID, englishOnly);
      wikipedia.answer(WIKIDATA_ID, {
        status: WIKI_BIOGRAPHY_LOOKUP.FOUND,
        intro: UKRAINIAN_INTRO,
        articleUrl: ARTICLE_URL,
      });

      await service.syncPerson(TMDB_ID, PERSON_FETCH_MODE.INTERACTIVE);

      expect(wikipedia.calls).toEqual([
        {
          wikidataId: WIKIDATA_ID,
          mode: PERSON_FETCH_MODE.INTERACTIVE,
          deadline: new Date(FIRST_DAY.getTime() + PERSON_INTERACTIVE_SYNC_BUDGET_MS),
        },
      ]);
      expect(storedBiography()).toEqual({
        biography: UKRAINIAN_INTRO,
        biographyLanguage: 'uk',
        biographySource: BIOGRAPHY_SOURCE.WIKIPEDIA,
        biographySourceUrl: ARTICLE_URL,
      });
    });

    it('never asks Wikipedia when TMDB has a Ukrainian bio', async () => {
      metadata.answer(
        TMDB_ID,
        tmdbPersonOf(TMDB_ID, [], { externalIds: { wikidata: WIKIDATA_ID } }),
      );

      await service.syncPerson(TMDB_ID, PERSON_FETCH_MODE.BACKGROUND);

      expect(wikipedia.calls).toEqual([]);
      expect(storedBiography()).toMatchObject({
        biographyLanguage: 'uk',
        biographySource: BIOGRAPHY_SOURCE.TMDB,
      });
    });

    it('never asks Wikipedia about an adult person', async () => {
      metadata.answer(TMDB_ID, { ...englishOnly, isAdult: true });

      await service.syncPerson(TMDB_ID, PERSON_FETCH_MODE.BACKGROUND);

      expect(wikipedia.calls).toEqual([]);
    });

    it('keeps the English bio when there is no Ukrainian article', async () => {
      metadata.answer(TMDB_ID, englishOnly);

      await service.syncPerson(TMDB_ID, PERSON_FETCH_MODE.BACKGROUND);

      expect(storedBiography()).toEqual({
        biography: 'Irish actor.',
        biographyLanguage: 'en',
        biographySource: BIOGRAPHY_SOURCE.TMDB,
        biographySourceUrl: null,
      });
    });

    it('keeps the stored Wikipedia bio when Wikipedia fails', async () => {
      people.people.set(
        TMDB_ID,
        storedPersonOf({
          tmdbId: TMDB_ID,
          biography: UKRAINIAN_INTRO,
          biographyLanguage: 'uk',
          biographySource: BIOGRAPHY_SOURCE.WIKIPEDIA,
          biographySourceUrl: ARTICLE_URL,
        }),
      );
      metadata.answer(TMDB_ID, englishOnly);
      wikipedia.answer(WIKIDATA_ID, new ExternalApiException(undefined, 'Wikimedia: 503'));

      const result = await service.syncPerson(TMDB_ID, PERSON_FETCH_MODE.BACKGROUND);

      expect(result.outcome).toBe(PERSON_SYNC_OUTCOME.SYNCED);
      expect(storedBiography()).toEqual({
        biography: UKRAINIAN_INTRO,
        biographyLanguage: 'uk',
        biographySource: BIOGRAPHY_SOURCE.WIKIPEDIA,
        biographySourceUrl: ARTICLE_URL,
      });
    });

    it('keeps the stored Wikipedia bio when TMDB sends no Wikidata id', async () => {
      people.people.set(
        TMDB_ID,
        storedPersonOf({
          tmdbId: TMDB_ID,
          biography: UKRAINIAN_INTRO,
          biographyLanguage: 'uk',
          biographySource: BIOGRAPHY_SOURCE.WIKIPEDIA,
          biographySourceUrl: ARTICLE_URL,
        }),
      );
      metadata.answer(TMDB_ID, { ...englishOnly, externalIds: {} });

      await service.syncPerson(TMDB_ID, PERSON_FETCH_MODE.BACKGROUND);

      expect(wikipedia.calls).toEqual([]);
      expect(storedBiography()).toMatchObject({
        biography: UKRAINIAN_INTRO,
        biographySource: BIOGRAPHY_SOURCE.WIKIPEDIA,
      });
    });

    it('stores the English bio when Wikipedia fails and nothing Ukrainian is stored', async () => {
      metadata.answer(TMDB_ID, englishOnly);
      wikipedia.answer(WIKIDATA_ID, new ExternalApiException(undefined, 'Wikimedia: timeout'));

      await service.syncPerson(TMDB_ID, PERSON_FETCH_MODE.BACKGROUND);

      expect(storedBiography()).toMatchObject({
        biography: 'Irish actor.',
        biographySource: BIOGRAPHY_SOURCE.TMDB,
      });
    });

    it('never sets a deadline on a background sync, however slow TMDB was', async () => {
      metadata.answer(TMDB_ID, englishOnly);
      const fetchPerson = metadata.fetchPerson.bind(metadata);
      jest.spyOn(metadata, 'fetchPerson').mockImplementation((tmdbId, mode) => {
        now = new Date(now.getTime() + 10_000);
        return fetchPerson(tmdbId, mode);
      });

      const result = await service.syncPerson(TMDB_ID, PERSON_FETCH_MODE.BACKGROUND);

      expect(wikipedia.calls).toEqual([
        { wikidataId: WIKIDATA_ID, mode: PERSON_FETCH_MODE.BACKGROUND, deadline: null },
      ]);
      expect(result).toMatchObject({ ukrainianBiographyDeferred: false });
    });

    it('keeps a stored Ukrainian bio when an interactive sync has no time for Wikipedia', async () => {
      people.people.set(
        TMDB_ID,
        storedPersonOf({
          tmdbId: TMDB_ID,
          biography: UKRAINIAN_INTRO,
          biographyLanguage: 'uk',
          biographySource: BIOGRAPHY_SOURCE.WIKIPEDIA,
          biographySourceUrl: ARTICLE_URL,
        }),
      );
      metadata.answer(TMDB_ID, englishOnly);
      wikipedia.answer(WIKIDATA_ID, new WikiLookupDeadlineError(WIKIDATA_ID));

      const result = await service.syncPerson(TMDB_ID, PERSON_FETCH_MODE.INTERACTIVE);

      expect(result).toMatchObject({ ukrainianBiographyDeferred: true });
      expect(storedBiography()).toMatchObject({
        biography: UKRAINIAN_INTRO,
        biographySource: BIOGRAPHY_SOURCE.WIKIPEDIA,
      });
    });
  });
});
