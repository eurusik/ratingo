import { MS_PER_MINUTE } from '@/common/constants';
import { utcDateFromDayId } from '@/common/utils/date.util';
import { PERSON_FETCH_MODE } from '@/modules/shared/contracts';
import { type IClockPort } from '@/modules/shared/clock';

import { PERSON_SYNC_RETRY_BACKOFF } from '@/modules/people/domain/constants/person-sync.constants';
import { PERSON_SYNC_OUTCOME } from '@/modules/people/domain/constants/person-sync-outcome';
import {
  FakePersonMetadata,
  InMemoryPersonCreditRepository,
  InMemoryPersonRepository,
  storedPersonOf,
  tmdbCreditOf,
  tmdbPersonOf,
} from '@/modules/people/testing/people-fakes.testing';
import { workEventHarnessOf } from '@/modules/people/testing/work-event-fakes.testing';

import { PersonSyncService } from './person-sync.service';

const TMDB_ID = 17419;
const FIRST_DAY = utcDateFromDayId('20261208');
const SECOND_DAY = utcDateFromDayId('20261209');

describe('PersonSyncService', () => {
  let now: Date;
  let metadata: FakePersonMetadata;
  let people: InMemoryPersonRepository;
  let credits: InMemoryPersonCreditRepository;
  let service: PersonSyncService;

  const clock: IClockPort = { now: () => now };
  const personId = `person-${TMDB_ID}`;

  beforeEach(() => {
    now = FIRST_DAY;
    metadata = new FakePersonMetadata();
    people = new InMemoryPersonRepository();
    credits = new InMemoryPersonCreditRepository(people);
    service = new PersonSyncService(
      metadata,
      people,
      credits,
      clock,
      workEventHarnessOf(people, credits, clock).service,
    );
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
});
