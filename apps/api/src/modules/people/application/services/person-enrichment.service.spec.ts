import { VISITOR_KIND, type VisitorKind } from '@/common/enums/visitor-kind.enum';
import { type Visitor } from '@/common/types/visitor.types';
import { addUtcDays, utcDateFromDayId } from '@/common/utils/date.util';
import { type IClockPort } from '@/modules/shared/clock';
import { PERSON_FETCH_MODE } from '@/modules/shared/contracts';

import {
  PERSON_INTERACTIVE_SYNC_BUDGET_MS,
  PERSON_REFRESH_AFTER_DAYS,
} from '@/modules/people/domain/constants/person-sync.constants';
import {
  PERSON_ENRICHMENT_OUTCOME,
  PERSON_INTERACTIVE_SYNCS_PER_CLIENT_PER_MINUTE,
} from '@/modules/people/domain/constants/person-tmdb-budget.constants';
import { type Person } from '@/modules/people/domain/entities/person';
import { PersonSourceRateLimitedError } from '@/modules/people/domain/errors/person-source-rate-limited.error';
import { WikiLookupDeadlineError } from '@/modules/people/domain/errors/wiki-lookup-deadline.error';
import { PERSON_SYNC_REASON } from '@/modules/people/domain/ports/person-sync-queue.port';
import {
  PERSON_TMDB_BUDGET_DECISION,
  type PersonTmdbBudgetDecision,
} from '@/modules/people/domain/ports/person-tmdb-budget.port';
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

import { PersonEnrichmentService } from './person-enrichment.service';

const TMDB_ID = 287;
const NOW = utcDateFromDayId('20261209');

const WIKIDATA_ID = 'Q81520';
const STOREFRONT_PERSON_TIMEOUT_MS = 5_000;

const visitorOf = (kind: VisitorKind, clientIp: string | null = null): Visitor => ({
  kind,
  clientIp,
});

describe('PersonEnrichmentService', () => {
  let now: Date;
  let metadata: FakePersonMetadata;
  let wikipedia: FakeWikiBiography;
  let people: InMemoryPersonRepository;
  let syncQueue: { enqueueSync: jest.Mock };
  let budget: { tryTake: jest.Mock<Promise<PersonTmdbBudgetDecision>, []>; pause: jest.Mock };
  let metrics: { record: jest.Mock };
  let clientBudget: { take: jest.Mock<Promise<number>, [string]> };
  let service: PersonEnrichmentService;

  const clock: IClockPort = { now: () => now };

  const englishOnly = tmdbPersonOf(TMDB_ID, [], {
    biography: 'Irish actor.',
    biographyLanguage: 'en',
    externalIds: { wikidata: WIKIDATA_ID },
  });

  const tmdbTakes = (ms: number): void => {
    const fetchPerson = metadata.fetchPerson.bind(metadata);
    jest.spyOn(metadata, 'fetchPerson').mockImplementation((tmdbId, mode) => {
      now = new Date(now.getTime() + ms);
      return fetchPerson(tmdbId, mode);
    });
  };
  const stub = storedPersonOf({ tmdbId: TMDB_ID, name: 'Brad Pitt' });
  const viewAsPerson = (person: Person) =>
    service.refreshForView(person, visitorOf(VISITOR_KIND.HUMAN));

  beforeEach(() => {
    now = NOW;
    metadata = new FakePersonMetadata();
    wikipedia = new FakeWikiBiography();
    people = new InMemoryPersonRepository();
    people.people.set(TMDB_ID, { ...stub });
    const credits = new InMemoryPersonCreditRepository(people);
    syncQueue = { enqueueSync: jest.fn().mockResolvedValue(undefined) };
    budget = {
      tryTake: jest.fn().mockResolvedValue(PERSON_TMDB_BUDGET_DECISION.GRANTED),
      pause: jest.fn().mockResolvedValue(undefined),
    };
    metrics = { record: jest.fn() };
    clientBudget = { take: jest.fn().mockResolvedValue(1) };
    service = new PersonEnrichmentService(
      personSyncServiceOf({
        metadata,
        people,
        credits,
        clock,
        workEvents: workEventHarnessOf(people, credits, clock).service,
        biographies: personBiographiesOf(people, clock, wikipedia),
      }),
      syncQueue,
      budget,
      metrics,
      clock,
      clientBudget,
    );
  });

  it('enriches a stub synchronously in interactive mode', async () => {
    metadata.answer(TMDB_ID, tmdbPersonOf(TMDB_ID, [tmdbCreditOf({ titleTmdbId: 1 })]));

    const person = await viewAsPerson(stub);

    expect(metadata.calls).toEqual([{ tmdbId: TMDB_ID, mode: PERSON_FETCH_MODE.INTERACTIVE }]);
    expect(person).toMatchObject({ name: 'Real Name', detailsSyncedAt: NOW, creditsSyncedAt: NOW });
    expect(syncQueue.enqueueSync).not.toHaveBeenCalled();
    expect(metrics.record).toHaveBeenCalledWith('synced');
  });

  it('shares one TMDB call and one budget token between concurrent views of the same stub', async () => {
    let release: () => void = () => undefined;
    metadata.holdUntil(new Promise<void>((resolve) => (release = resolve)));
    metadata.answer(TMDB_ID, tmdbPersonOf(TMDB_ID, []));

    const views = [viewAsPerson(stub), viewAsPerson(stub)];
    release();
    const [first, second] = await Promise.all(views);

    expect(metadata.calls).toHaveLength(1);
    expect(budget.tryTake).toHaveBeenCalledTimes(1);
    expect(second).toBe(first);
  });

  it('calls TMDB again for a later view once the first enrichment has finished', async () => {
    metadata.answer(TMDB_ID, new Error('TMDB 503'));
    await viewAsPerson(stub);

    await viewAsPerson(stub);

    expect(metadata.calls).toHaveLength(2);
  });

  it('serves the stub and queues a background sync when TMDB fails', async () => {
    metadata.answer(TMDB_ID, new Error('TMDB 503'));

    const person = await viewAsPerson(stub);

    expect(person).toBe(stub);
    expect(syncQueue.enqueueSync).toHaveBeenCalledWith(TMDB_ID, PERSON_SYNC_REASON.VIEWED);
    expect(metrics.record).toHaveBeenCalledWith('failed');
  });

  describe('TMDB budget', () => {
    it.each([
      [PERSON_TMDB_BUDGET_DECISION.OVER_BUDGET, 'over_budget'],
      [PERSON_TMDB_BUDGET_DECISION.PAUSED, 'paused'],
    ] as const)(
      'serves every stub as it is with no TMDB call and no job when the budget says %s',
      async (decision, outcome) => {
        budget.tryTake.mockResolvedValue(decision);
        const stubs = Array.from({ length: 20 }, (_, index) =>
          storedPersonOf({ tmdbId: 1000 + index, name: `Person ${index}` }),
        );

        const served = await Promise.all(stubs.map((person) => viewAsPerson(person)));

        expect(served).toEqual(stubs);
        expect(metadata.calls).toEqual([]);
        expect(syncQueue.enqueueSync).not.toHaveBeenCalled();
        expect(metrics.record).toHaveBeenCalledTimes(20);
        expect(metrics.record).toHaveBeenCalledWith(outcome);
      },
    );

    it('serves the stub with no TMDB call when Redis cannot answer', async () => {
      budget.tryTake.mockRejectedValue(new Error('Connection is closed.'));

      await expect(viewAsPerson(stub)).resolves.toBe(stub);
      expect(metadata.calls).toEqual([]);
      expect(syncQueue.enqueueSync).not.toHaveBeenCalled();
      expect(metrics.record).toHaveBeenCalledWith('budget_unavailable');
    });

    it('pauses every process for the Retry-After of a 429 and queues no job', async () => {
      metadata.answer(TMDB_ID, new PersonSourceRateLimitedError(30_000));

      await expect(viewAsPerson(stub)).resolves.toBe(stub);
      expect(budget.pause).toHaveBeenCalledWith(30);
      expect(syncQueue.enqueueSync).not.toHaveBeenCalled();
      expect(metrics.record).toHaveBeenCalledWith('failed');
    });

    it('keeps the backoff of the person on a 429', async () => {
      metadata.answer(TMDB_ID, new PersonSourceRateLimitedError(null));

      await viewAsPerson(stub);

      expect(budget.pause).toHaveBeenCalledWith(10);
      expect(people.people.get(TMDB_ID)?.syncRetryAt).not.toBeNull();
    });

    it('still serves the stub when the pause cannot be stored', async () => {
      metadata.answer(TMDB_ID, new PersonSourceRateLimitedError(5_000));
      budget.pause.mockRejectedValue(new Error('Connection is closed.'));

      await expect(viewAsPerson(stub)).resolves.toBe(stub);
      expect(syncQueue.enqueueSync).not.toHaveBeenCalled();
    });

    it('counts a person TMDB no longer has as gone', async () => {
      metadata.answer(TMDB_ID, null);

      await viewAsPerson(stub);

      expect(metrics.record).toHaveBeenCalledWith('gone');
    });

    it('takes no budget for a person who needs no TMDB call', async () => {
      const fresh = { ...stub, detailsSyncedAt: NOW, creditsSyncedAt: NOW };

      await viewAsPerson(fresh);

      expect(budget.tryTake).not.toHaveBeenCalled();
      expect(metrics.record).not.toHaveBeenCalled();
    });
  });

  it('still serves the stub when queueing the background sync fails', async () => {
    metadata.answer(TMDB_ID, new Error('timeout'));
    syncQueue.enqueueSync.mockRejectedValue(new Error('redis down'));

    await expect(viewAsPerson(stub)).resolves.toBe(stub);
  });

  it('serves a failing stub without calling TMDB or queueing while its retry time is in the future', async () => {
    const backingOff = { ...stub, syncRetryAt: addUtcDays(NOW, 1) };

    await expect(viewAsPerson(backingOff)).resolves.toBe(backingOff);
    expect(metadata.calls).toEqual([]);
    expect(syncQueue.enqueueSync).not.toHaveBeenCalled();
  });

  it('tries a failing stub again once the retry time has passed', async () => {
    metadata.answer(TMDB_ID, tmdbPersonOf(TMDB_ID, [tmdbCreditOf({ titleTmdbId: 1 })]));
    const due = { ...stub, syncRetryAt: addUtcDays(NOW, -1) };

    await viewAsPerson(due);

    expect(metadata.calls).toEqual([{ tmdbId: TMDB_ID, mode: PERSON_FETCH_MODE.INTERACTIVE }]);
  });

  it('returns a fresh person as it is, without TMDB or the queue', async () => {
    const fresh = { ...stub, detailsSyncedAt: NOW, creditsSyncedAt: NOW };

    await expect(viewAsPerson(fresh)).resolves.toBe(fresh);
    expect(metadata.calls).toEqual([]);
    expect(syncQueue.enqueueSync).not.toHaveBeenCalled();
  });

  it('returns a person older than a week as it is and queues a refresh', async () => {
    const weekAgo = addUtcDays(NOW, -PERSON_REFRESH_AFTER_DAYS);
    const stale = { ...stub, detailsSyncedAt: weekAgo, creditsSyncedAt: weekAgo };

    await expect(viewAsPerson(stale)).resolves.toBe(stale);
    expect(metadata.calls).toEqual([]);
    expect(syncQueue.enqueueSync).toHaveBeenCalledWith(TMDB_ID, PERSON_SYNC_REASON.VIEWED);
  });

  describe('visitors that get the stored page only', () => {
    it.each([VISITOR_KIND.AI_TRAINING, VISITOR_KIND.OTHER_BOT])(
      'serves a %s the stub with no TMDB call, no budget and no queued job',
      async (visitor) => {
        metadata.answer(TMDB_ID, tmdbPersonOf(TMDB_ID, [tmdbCreditOf({ titleTmdbId: 1 })]));

        await expect(service.refreshForView(stub, visitorOf(visitor))).resolves.toBe(stub);

        expect(metadata.calls).toEqual([]);
        expect(budget.tryTake).not.toHaveBeenCalled();
        expect(syncQueue.enqueueSync).not.toHaveBeenCalled();
        expect(metrics.record).toHaveBeenCalledWith(PERSON_ENRICHMENT_OUTCOME.BOT_SKIPPED);
        expect(people.people.get(TMDB_ID)).toEqual(stub);
      },
    );

    it.each([VISITOR_KIND.AI_TRAINING, VISITOR_KIND.OTHER_BOT])(
      'queues no refresh for a %s on a person older than a week',
      async (visitor) => {
        const weekAgo = addUtcDays(NOW, -PERSON_REFRESH_AFTER_DAYS);
        const stale = { ...stub, detailsSyncedAt: weekAgo, creditsSyncedAt: weekAgo };

        await expect(service.refreshForView(stale, visitorOf(visitor))).resolves.toBe(stale);

        expect(syncQueue.enqueueSync).not.toHaveBeenCalled();
        expect(metrics.record).not.toHaveBeenCalled();
      },
    );
  });

  describe('interactive syncs per client', () => {
    const CRAWLER_IP = '35.209.221.99';

    beforeEach(() => {
      metadata.answer(TMDB_ID, tmdbPersonOf(TMDB_ID, [tmdbCreditOf({ titleTmdbId: 1 })]));
    });

    it('syncs a stub for a client within its minute budget', async () => {
      clientBudget.take.mockResolvedValue(PERSON_INTERACTIVE_SYNCS_PER_CLIENT_PER_MINUTE);

      const person = await service.refreshForView(stub, visitorOf(VISITOR_KIND.HUMAN, CRAWLER_IP));

      expect(clientBudget.take).toHaveBeenCalledWith(CRAWLER_IP);
      expect(person.creditsSyncedAt).not.toBeNull();
    });

    it('serves the stored stub to a client past its budget, with no TMDB call, token or job', async () => {
      clientBudget.take.mockResolvedValue(PERSON_INTERACTIVE_SYNCS_PER_CLIENT_PER_MINUTE + 1);

      await expect(
        service.refreshForView(stub, visitorOf(VISITOR_KIND.HUMAN, CRAWLER_IP)),
      ).resolves.toBe(stub);

      expect(metadata.calls).toEqual([]);
      expect(budget.tryTake).not.toHaveBeenCalled();
      expect(syncQueue.enqueueSync).not.toHaveBeenCalled();
      expect(metrics.record).toHaveBeenCalledWith(PERSON_ENRICHMENT_OUTCOME.IP_OVER_BUDGET);
      expect(people.people.get(TMDB_ID)).toEqual(stub);
    });

    it.each([VISITOR_KIND.SEARCH, VISITOR_KIND.AI_SEARCH])(
      'never holds back %s by its address, so indexing keeps the shared budget only',
      async (kind) => {
        clientBudget.take.mockResolvedValue(PERSON_INTERACTIVE_SYNCS_PER_CLIENT_PER_MINUTE + 1);

        const person = await service.refreshForView(stub, visitorOf(kind, CRAWLER_IP));

        expect(clientBudget.take).not.toHaveBeenCalled();
        expect(person.creditsSyncedAt).not.toBeNull();
      },
    );

    it('counts an IPv6 client by its /64 network', async () => {
      await service.refreshForView(stub, visitorOf(VISITOR_KIND.HUMAN, '2001:db8:85a3:1:2:3:4:5'));

      expect(clientBudget.take).toHaveBeenCalledWith('2001:db8:85a3:1::/64');
    });

    it('takes no client budget when the client is unknown', async () => {
      await service.refreshForView(stub, visitorOf(VISITOR_KIND.HUMAN));

      expect(clientBudget.take).not.toHaveBeenCalled();
      expect(metadata.calls).toHaveLength(1);
    });

    it('takes no client budget for a person who needs no TMDB call', async () => {
      const fresh = { ...stub, detailsSyncedAt: NOW, creditsSyncedAt: NOW };

      await service.refreshForView(fresh, visitorOf(VISITOR_KIND.HUMAN, CRAWLER_IP));

      expect(clientBudget.take).not.toHaveBeenCalled();
    });

    it('falls back to the shared budget when Redis cannot count the client', async () => {
      clientBudget.take.mockRejectedValue(new Error('redis down'));

      const person = await service.refreshForView(stub, visitorOf(VISITOR_KIND.HUMAN, CRAWLER_IP));

      expect(budget.tryTake).toHaveBeenCalled();
      expect(person.creditsSyncedAt).not.toBeNull();
    });
  });

  describe('search engines and AI search agents', () => {
    it.each([VISITOR_KIND.SEARCH, VISITOR_KIND.AI_SEARCH])(
      'enriches a stub for %s like for a person',
      async (visitor) => {
        metadata.answer(TMDB_ID, tmdbPersonOf(TMDB_ID, [tmdbCreditOf({ titleTmdbId: 1 })]));

        const person = await service.refreshForView(stub, visitorOf(visitor));

        expect(metadata.calls).toEqual([{ tmdbId: TMDB_ID, mode: PERSON_FETCH_MODE.INTERACTIVE }]);
        expect(person.creditsSyncedAt).not.toBeNull();
        expect(metrics.record).toHaveBeenCalledWith(PERSON_ENRICHMENT_OUTCOME.SYNCED);
      },
    );
  });

  describe('Ukrainian bio on a first view', () => {
    it('leaves Wikipedia to a background sync when TMDB was slow', async () => {
      metadata.answer(TMDB_ID, englishOnly);
      tmdbTakes(3_500);

      const person = await viewAsPerson(stub);

      expect(wikipedia.calls).toEqual([]);
      expect(person).toMatchObject({ biography: 'Irish actor.', biographyLanguage: 'en' });
      expect(syncQueue.enqueueSync).toHaveBeenCalledWith(TMDB_ID, PERSON_SYNC_REASON.VIEWED);
    });

    it('still reads Wikipedia when TMDB answered quickly', async () => {
      metadata.answer(TMDB_ID, englishOnly);
      wikipedia.answer(WIKIDATA_ID, {
        status: WIKI_BIOGRAPHY_LOOKUP.FOUND,
        intro: 'Пірс Броснан — ірландський актор.',
        articleUrl: 'https://uk.wikipedia.org/wiki/%D0%9F%D1%96%D1%80%D1%81',
      });
      tmdbTakes(500);

      const person = await viewAsPerson(stub);

      expect(person).toMatchObject({ biographyLanguage: 'uk', biographySource: 'wikipedia' });
      expect(syncQueue.enqueueSync).not.toHaveBeenCalled();
    });

    it('queues a background sync when Wikipedia runs out of time', async () => {
      metadata.answer(TMDB_ID, englishOnly);
      wikipedia.answer(WIKIDATA_ID, new WikiLookupDeadlineError(WIKIDATA_ID));

      const person = await viewAsPerson(stub);

      expect(person.biographyLanguage).toBe('en');
      expect(syncQueue.enqueueSync).toHaveBeenCalledWith(TMDB_ID, PERSON_SYNC_REASON.VIEWED);
    });

    it('gives Wikipedia a deadline that ends before the storefront gives up', async () => {
      metadata.answer(TMDB_ID, englishOnly);
      tmdbTakes(1_000);

      await viewAsPerson(stub);

      const [call] = wikipedia.calls;
      expect(call.deadline).not.toBeNull();
      expect(call.deadline!.getTime() - NOW.getTime()).toBe(PERSON_INTERACTIVE_SYNC_BUDGET_MS);
      expect(PERSON_INTERACTIVE_SYNC_BUDGET_MS).toBeLessThan(STOREFRONT_PERSON_TIMEOUT_MS);
    });
  });
});
