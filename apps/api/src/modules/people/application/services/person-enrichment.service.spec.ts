import { addUtcDays, utcDateFromDayId } from '@/common/utils/date.util';
import { type IClockPort } from '@/modules/shared/clock';
import { PERSON_FETCH_MODE } from '@/modules/shared/contracts';

import { PERSON_REFRESH_AFTER_DAYS } from '@/modules/people/domain/constants/person-sync.constants';
import { PERSON_SYNC_REASON } from '@/modules/people/domain/ports/person-sync-queue.port';
import {
  FakePersonMetadata,
  InMemoryPersonCreditRepository,
  InMemoryPersonRepository,
  personBiographiesOf,
  storedPersonOf,
  tmdbCreditOf,
  tmdbPersonOf,
} from '@/modules/people/testing/people-fakes.testing';
import { workEventHarnessOf } from '@/modules/people/testing/work-event-fakes.testing';

import { PersonEnrichmentService } from './person-enrichment.service';
import { PersonSyncService } from './person-sync.service';

const TMDB_ID = 287;
const NOW = utcDateFromDayId('20261209');

describe('PersonEnrichmentService', () => {
  let metadata: FakePersonMetadata;
  let people: InMemoryPersonRepository;
  let syncQueue: { enqueueSync: jest.Mock };
  let service: PersonEnrichmentService;

  const clock: IClockPort = { now: () => NOW };
  const stub = storedPersonOf({ tmdbId: TMDB_ID, name: 'Brad Pitt' });

  beforeEach(() => {
    metadata = new FakePersonMetadata();
    people = new InMemoryPersonRepository();
    people.people.set(TMDB_ID, { ...stub });
    const credits = new InMemoryPersonCreditRepository(people);
    syncQueue = { enqueueSync: jest.fn().mockResolvedValue(undefined) };
    service = new PersonEnrichmentService(
      new PersonSyncService(
        metadata,
        people,
        credits,
        clock,
        workEventHarnessOf(people, credits, clock).service,
        personBiographiesOf(people),
      ),
      syncQueue,
      clock,
    );
  });

  it('enriches a stub synchronously in interactive mode', async () => {
    metadata.answer(TMDB_ID, tmdbPersonOf(TMDB_ID, [tmdbCreditOf({ titleTmdbId: 1 })]));

    const person = await service.refreshForView(stub);

    expect(metadata.calls).toEqual([{ tmdbId: TMDB_ID, mode: PERSON_FETCH_MODE.INTERACTIVE }]);
    expect(person).toMatchObject({ name: 'Real Name', detailsSyncedAt: NOW, creditsSyncedAt: NOW });
    expect(syncQueue.enqueueSync).not.toHaveBeenCalled();
  });

  it('shares one TMDB call between concurrent views of the same stub', async () => {
    let release: () => void = () => undefined;
    metadata.holdUntil(new Promise<void>((resolve) => (release = resolve)));
    metadata.answer(TMDB_ID, tmdbPersonOf(TMDB_ID, []));

    const views = [service.refreshForView(stub), service.refreshForView(stub)];
    release();
    const [first, second] = await Promise.all(views);

    expect(metadata.calls).toHaveLength(1);
    expect(second).toBe(first);
  });

  it('calls TMDB again for a later view once the first enrichment has finished', async () => {
    metadata.answer(TMDB_ID, new Error('TMDB 429'));
    await service.refreshForView(stub);

    await service.refreshForView(stub);

    expect(metadata.calls).toHaveLength(2);
  });

  it('serves the stub and queues a background sync when TMDB is rate limited', async () => {
    metadata.answer(TMDB_ID, new Error('TMDB 429'));

    const person = await service.refreshForView(stub);

    expect(person).toBe(stub);
    expect(syncQueue.enqueueSync).toHaveBeenCalledWith(TMDB_ID, PERSON_SYNC_REASON.VIEWED);
  });

  it('still serves the stub when queueing the background sync fails', async () => {
    metadata.answer(TMDB_ID, new Error('timeout'));
    syncQueue.enqueueSync.mockRejectedValue(new Error('redis down'));

    await expect(service.refreshForView(stub)).resolves.toBe(stub);
  });

  it('serves a failing stub without calling TMDB or queueing while its retry time is in the future', async () => {
    const backingOff = { ...stub, syncRetryAt: addUtcDays(NOW, 1) };

    await expect(service.refreshForView(backingOff)).resolves.toBe(backingOff);
    expect(metadata.calls).toEqual([]);
    expect(syncQueue.enqueueSync).not.toHaveBeenCalled();
  });

  it('tries a failing stub again once the retry time has passed', async () => {
    metadata.answer(TMDB_ID, tmdbPersonOf(TMDB_ID, [tmdbCreditOf({ titleTmdbId: 1 })]));
    const due = { ...stub, syncRetryAt: addUtcDays(NOW, -1) };

    await service.refreshForView(due);

    expect(metadata.calls).toEqual([{ tmdbId: TMDB_ID, mode: PERSON_FETCH_MODE.INTERACTIVE }]);
  });

  it('returns a fresh person as it is, without TMDB or the queue', async () => {
    const fresh = { ...stub, detailsSyncedAt: NOW, creditsSyncedAt: NOW };

    await expect(service.refreshForView(fresh)).resolves.toBe(fresh);
    expect(metadata.calls).toEqual([]);
    expect(syncQueue.enqueueSync).not.toHaveBeenCalled();
  });

  it('returns a person older than a week as it is and queues a refresh', async () => {
    const weekAgo = addUtcDays(NOW, -PERSON_REFRESH_AFTER_DAYS);
    const stale = { ...stub, detailsSyncedAt: weekAgo, creditsSyncedAt: weekAgo };

    await expect(service.refreshForView(stale)).resolves.toBe(stale);
    expect(metadata.calls).toEqual([]);
    expect(syncQueue.enqueueSync).toHaveBeenCalledWith(TMDB_ID, PERSON_SYNC_REASON.VIEWED);
  });
});
