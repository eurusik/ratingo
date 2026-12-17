import { MediaType } from '@/common/enums/media-type.enum';
import { MovieStatus } from '@/common/enums/movie-status.enum';
import { ShowStatus } from '@/common/enums/show-status.enum';
import { addUtcDays, utcDateFromDayId } from '@/common/utils/date.util';
import { type IClockPort } from '@/modules/shared/clock';
import {
  PERSON_FETCH_MODE,
  PERSON_WORK_NOTIFY_WINDOW_DAYS,
  type NormalizedPersonCredit,
} from '@/modules/shared/contracts';

import { CREDIT_GROUP } from '@/modules/people/domain/constants/credit-group';
import { TITLE_IMPORTS_PER_PERSON_RUN } from '@/modules/people/domain/constants/work-event.constants';
import { WORK_EVENT_KIND } from '@/modules/people/domain/constants/work-event-kind';
import {
  FakePersonMetadata,
  InMemoryPersonCreditRepository,
  InMemoryPersonRepository,
  personBiographiesOf,
  storedPersonOf,
  tmdbCreditOf,
  tmdbPersonOf,
} from '@/modules/people/testing/people-fakes.testing';
import {
  workEventHarnessOf,
  type WorkEventHarness,
} from '@/modules/people/testing/work-event-fakes.testing';

import { personSyncServiceOf } from '@/modules/people/testing/person-document-fakes.testing';

import { type PersonSyncService } from './person-sync.service';

const TMDB_ID = 17419;
const PERSON_ID = `person-${TMDB_ID}`;
const FOLLOWED_AT = utcDateFromDayId('20261201');
const BASELINE_DAY = utcDateFromDayId('20261208');
const NEXT_DAY = utcDateFromDayId('20261209');
const FUTURE = '2027-06-01';
const SHOW_PREMIERED = '2015-04-12';
const movie = (titleTmdbId: number) => ({ mediaType: MediaType.MOVIE, titleTmdbId });
const show = (titleTmdbId: number) => ({ mediaType: MediaType.SHOW, titleTmdbId });
const regularOf = (titleTmdbId: number, overrides: Partial<NormalizedPersonCredit> = {}) =>
  tmdbCreditOf({
    titleTmdbId,
    mediaType: MediaType.SHOW,
    character: 'Detective',
    episodeCount: 8,
    releaseDate: SHOW_PREMIERED,
    ...overrides,
  });

describe('PersonWorkEventService', () => {
  let now: Date;
  let metadata: FakePersonMetadata;
  let people: InMemoryPersonRepository;
  let credits: InMemoryPersonCreditRepository;
  let harness: WorkEventHarness;
  let sync: PersonSyncService;

  const clock: IClockPort = { now: () => now };

  const syncWith = async (tmdbCredits: NormalizedPersonCredit[]) => {
    metadata.answer(TMDB_ID, tmdbPersonOf(TMDB_ID, tmdbCredits));
    await sync.syncPerson(TMDB_ID, PERSON_FETCH_MODE.BACKGROUND);
  };

  const baseline = async (tmdbCredits: NormalizedPersonCredit[] = []) => {
    now = BASELINE_DAY;
    await syncWith(tmdbCredits);
    now = NEXT_DAY;
  };

  const events = () => credits.ledger.events;

  beforeEach(() => {
    now = BASELINE_DAY;
    metadata = new FakePersonMetadata();
    people = new InMemoryPersonRepository();
    credits = new InMemoryPersonCreditRepository(people);
    harness = workEventHarnessOf(people, credits, clock);
    sync = personSyncServiceOf({
      metadata,
      people,
      credits,
      clock,
      workEvents: harness.service,
      biographies: personBiographiesOf(people, clock),
    });
    people.people.set(TMDB_ID, storedPersonOf({ tmdbId: TMDB_ID }));
    harness.repository.follow(PERSON_ID, FOLLOWED_AT);
  });

  describe('on a person sync', () => {
    it('writes no event during the baseline sync, even for future credits', async () => {
      await baseline([tmdbCreditOf({ titleTmdbId: 1, releaseDate: FUTURE })]);

      expect(events()).toEqual([]);
      expect(harness.notifier.requests).toEqual([]);
      expect(harness.imports.all()).toEqual([]);
    });

    it('writes no event for an old credit that appears later', async () => {
      await baseline();

      await syncWith([tmdbCreditOf({ titleTmdbId: 1, releaseDate: '2010-01-01' })]);

      expect(events()).toEqual([]);
    });

    it('writes one announced event for a new future credit and asks to notify', async () => {
      await baseline();
      harness.repository.addCatalogTitle(movie(1), MovieStatus.POST_PRODUCTION);

      await syncWith([tmdbCreditOf({ titleTmdbId: 1, releaseDate: FUTURE })]);

      expect(events()).toEqual([
        expect.objectContaining({
          personId: PERSON_ID,
          ...movie(1),
          kind: WORK_EVENT_KIND.ANNOUNCED,
          dedupeKey: '',
          titleStatus: MovieStatus.POST_PRODUCTION,
          releaseDate: FUTURE,
          occurredAt: NEXT_DAY,
        }),
      ]);
      expect(harness.notifier.requests).toEqual([movie(1)]);
      expect(harness.imports.all()).toEqual([]);
    });

    it('imports the title of a future credit outside the catalog, then asks to notify', async () => {
      await baseline();

      await syncWith([tmdbCreditOf({ titleTmdbId: 1, releaseDate: FUTURE })]);

      expect(events()).toHaveLength(1);
      expect(harness.imports.all()).toEqual([movie(1)]);
      expect(harness.notifier.requests).toEqual([]);

      harness.repository.addCatalogTitle(movie(1), MovieStatus.IN_PRODUCTION);
      await harness.service.recordTitleSynced(movie(1));

      expect(events()).toHaveLength(1);
      expect(harness.notifier.requests).toEqual([movie(1)]);
    });

    it('never writes a second event when a removed credit comes back', async () => {
      await baseline();
      await syncWith([tmdbCreditOf({ titleTmdbId: 1, releaseDate: FUTURE })]);
      now = addUtcDays(NEXT_DAY, 1);
      await syncWith([]);
      now = addUtcDays(NEXT_DAY, 2);

      await syncWith([tmdbCreditOf({ titleTmdbId: 1, releaseDate: FUTURE })]);

      expect(events()).toHaveLength(1);
      expect(events()[0].occurredAt).toEqual(NEXT_DAY);
    });

    it('writes the event but imports and notifies nothing for a person nobody follows', async () => {
      harness.repository.follows.length = 0;
      await baseline();
      harness.repository.addCatalogTitle(movie(2), MovieStatus.PLANNED);

      await syncWith([
        tmdbCreditOf({ titleTmdbId: 1, releaseDate: null }),
        tmdbCreditOf({ titleTmdbId: 2, releaseDate: FUTURE }),
      ]);

      expect(events().map((event) => event.titleTmdbId)).toEqual([2]);
      expect(harness.imports.all()).toEqual([]);
      expect(harness.notifier.requests).toEqual([]);
    });

    it('leaves imports and notify requests to the background sync when a view refreshes', async () => {
      await baseline();
      harness.repository.addCatalogTitle(movie(1), MovieStatus.PLANNED);
      metadata.answer(
        TMDB_ID,
        tmdbPersonOf(TMDB_ID, [
          tmdbCreditOf({ titleTmdbId: 1, releaseDate: FUTURE }),
          tmdbCreditOf({ titleTmdbId: 2, releaseDate: null }),
        ]),
      );

      await sync.syncPerson(TMDB_ID, PERSON_FETCH_MODE.INTERACTIVE);

      expect(events()).toHaveLength(1);
      expect(harness.notifier.requests).toEqual([]);
      expect(harness.imports.all()).toEqual([]);

      now = addUtcDays(NEXT_DAY, 1);
      await syncWith([
        tmdbCreditOf({ titleTmdbId: 1, releaseDate: FUTURE }),
        tmdbCreditOf({ titleTmdbId: 2, releaseDate: null }),
      ]);

      expect(harness.notifier.requests).toEqual([movie(1)]);
      expect(harness.imports.all()).toEqual([movie(2)]);
    });

    it('keeps the sync successful when a follow-up request fails', async () => {
      await baseline();
      harness.repository.addCatalogTitle(movie(1), MovieStatus.PLANNED);
      jest
        .spyOn(harness.notifier, 'requestNotification')
        .mockRejectedValueOnce(new Error('redis down'));

      await expect(
        syncWith([tmdbCreditOf({ titleTmdbId: 1, releaseDate: FUTURE })]),
      ).resolves.toBeUndefined();
      expect(events()).toHaveLength(1);
    });
  });

  describe('an undated credit outside the catalog', () => {
    it('is imported first and announced after the import when the title is pre-release', async () => {
      await baseline();

      await syncWith([tmdbCreditOf({ titleTmdbId: 1, releaseDate: null })]);

      expect(events()).toEqual([]);
      expect(harness.imports.all()).toEqual([movie(1)]);

      harness.repository.addCatalogTitle(movie(1), MovieStatus.PLANNED);
      await harness.service.recordTitleSynced(movie(1));

      expect(events()).toEqual([
        expect.objectContaining({
          ...movie(1),
          releaseDate: null,
          titleStatus: MovieStatus.PLANNED,
        }),
      ]);
      expect(harness.notifier.requests).toEqual([movie(1)]);
    });

    it('stays silent after the import when the title is already released', async () => {
      await baseline();
      await syncWith([tmdbCreditOf({ titleTmdbId: 1, releaseDate: null })]);

      harness.repository.addCatalogTitle(movie(1), MovieStatus.RELEASED);
      await harness.service.recordTitleSynced(movie(1));

      expect(events()).toEqual([]);
      expect(harness.notifier.requests).toEqual([]);
    });

    it('imports at most five titles per person per run, most popular first', async () => {
      await baseline();

      await syncWith(
        Array.from({ length: 7 }, (_, index) =>
          tmdbCreditOf({ titleTmdbId: index + 1, releaseDate: null, popularity: index }),
        ),
      );

      expect(harness.imports.all()).toEqual([7, 6, 5, 4, 3].map(movie));
      expect(harness.imports.all()).toHaveLength(TITLE_IMPORTS_PER_PERSON_RUN);
    });
  });

  describe('a new credit on a show that is already airing', () => {
    it('announces a regular joining a show whose next season is announced', async () => {
      await baseline();
      harness.repository.addCatalogTitle(show(1), ShowStatus.RETURNING_SERIES);
      harness.repository.setNextAiring(show(1), utcDateFromDayId('20270115'));

      await syncWith([regularOf(1)]);

      expect(events()).toEqual([
        expect.objectContaining({
          ...show(1),
          releaseDate: '2027-01-15',
          titleStatus: ShowStatus.RETURNING_SERIES,
          occurredAt: NEXT_DAY,
        }),
      ]);
      expect(harness.notifier.requests).toEqual([show(1)]);
    });

    it('stays silent when the show has no season or episode coming', async () => {
      await baseline();
      harness.repository.addCatalogTitle(show(1), ShowStatus.RETURNING_SERIES);
      harness.repository.setNextAiring(show(1), utcDateFromDayId('20261201'));

      await syncWith([regularOf(1)]);

      expect(events()).toEqual([]);
      expect(harness.notifier.requests).toEqual([]);
    });

    it('imports a show outside the catalog and announces it once its next season is known', async () => {
      await baseline();

      await syncWith([regularOf(1)]);

      expect(events()).toEqual([]);
      expect(harness.imports.all()).toEqual([show(1)]);

      harness.repository.addCatalogTitle(show(1), ShowStatus.RETURNING_SERIES);
      harness.repository.setNextAiring(show(1), utcDateFromDayId('20270115'));
      now = addUtcDays(NEXT_DAY, 1);
      await harness.service.recordTitleSynced(show(1));

      expect(events()).toEqual([
        expect.objectContaining({ ...show(1), releaseDate: '2027-01-15', occurredAt: NEXT_DAY }),
      ]);
      expect(harness.notifier.requests).toEqual([show(1)]);
    });

    it('stays silent after the import when the show has nothing coming', async () => {
      await baseline();
      await syncWith([regularOf(1)]);

      harness.repository.addCatalogTitle(show(1), ShowStatus.ENDED);
      await harness.service.recordTitleSynced(show(1));

      expect(events()).toEqual([]);
      expect(harness.notifier.requests).toEqual([]);
    });
  });

  describe('title imports', () => {
    it('never retries titles the catalog holds but cannot serve, so other titles get the slots', async () => {
      await baseline();
      const broken = [1, 2, 3, 4, 5].map(movie);
      broken.forEach((title) => harness.repository.addUnavailableTitle(title));

      await syncWith([
        ...broken.map(({ titleTmdbId }) =>
          tmdbCreditOf({ titleTmdbId, releaseDate: FUTURE, popularity: 90 }),
        ),
        tmdbCreditOf({ titleTmdbId: 6, releaseDate: null, popularity: 1 }),
      ]);

      expect(harness.imports.all()).toEqual([movie(6)]);
      expect(harness.notifier.requests).toEqual([]);
    });

    it('imports the newest credits first', async () => {
      await baseline();
      await syncWith(
        Array.from({ length: TITLE_IMPORTS_PER_PERSON_RUN }, (_, index) =>
          tmdbCreditOf({ titleTmdbId: index + 1, releaseDate: null, popularity: 90 }),
        ),
      );
      now = addUtcDays(NEXT_DAY, 1);
      const imported = harness.imports.all().length;

      await syncWith([
        ...Array.from({ length: TITLE_IMPORTS_PER_PERSON_RUN }, (_, index) =>
          tmdbCreditOf({ titleTmdbId: index + 1, releaseDate: null, popularity: 90 }),
        ),
        tmdbCreditOf({ titleTmdbId: 99, releaseDate: null, popularity: 1 }),
      ]);

      expect(harness.imports.all().slice(imported)[0]).toEqual(movie(99));
    });

    it('stops importing credits first seen before the notify window', async () => {
      await baseline();
      await syncWith([tmdbCreditOf({ titleTmdbId: 1, releaseDate: null })]);
      now = addUtcDays(NEXT_DAY, PERSON_WORK_NOTIFY_WINDOW_DAYS + 1);
      const imported = harness.imports.all().length;

      await syncWith([tmdbCreditOf({ titleTmdbId: 1, releaseDate: null })]);

      expect(harness.imports.all()).toHaveLength(imported);
    });
  });

  describe('the roles a follower asked for', () => {
    it('neither notifies nor imports for a role no follower wants', async () => {
      harness.repository.follows.length = 0;
      harness.repository.follow(PERSON_ID, FOLLOWED_AT, [CREDIT_GROUP.DIRECTING]);
      await baseline();
      harness.repository.addCatalogTitle(movie(1), MovieStatus.PLANNED);

      await syncWith([
        tmdbCreditOf({ titleTmdbId: 1, releaseDate: FUTURE }),
        tmdbCreditOf({ titleTmdbId: 2, releaseDate: null }),
      ]);
      await harness.service.recordTitleSynced(movie(1));

      expect(events()).toHaveLength(1);
      expect(harness.notifier.requests).toEqual([]);
      expect(harness.imports.all()).toEqual([]);
    });

    it('notifies and imports when one of the followers wants the role', async () => {
      harness.repository.follows.length = 0;
      harness.repository.follow(PERSON_ID, FOLLOWED_AT, [CREDIT_GROUP.DIRECTING]);
      harness.repository.follow(PERSON_ID, FOLLOWED_AT, [
        CREDIT_GROUP.WRITING,
        CREDIT_GROUP.ACTING,
      ]);
      await baseline();
      harness.repository.addCatalogTitle(movie(1), MovieStatus.PLANNED);

      await syncWith([
        tmdbCreditOf({ titleTmdbId: 1, releaseDate: FUTURE }),
        tmdbCreditOf({ titleTmdbId: 2, releaseDate: null }),
      ]);

      expect(harness.notifier.requests).toEqual([movie(1)]);
      expect(harness.imports.all()).toEqual([movie(2)]);
    });
  });

  describe('an event written after an import', () => {
    it('keeps the time the credit was first seen, so a later follower is not alerted', async () => {
      harness.repository.follows.length = 0;
      await baseline();
      await syncWith([tmdbCreditOf({ titleTmdbId: 1, releaseDate: null })]);
      const followedAt = addUtcDays(NEXT_DAY, 2);
      harness.repository.follow(PERSON_ID, followedAt);
      now = addUtcDays(followedAt, 1);
      await syncWith([tmdbCreditOf({ titleTmdbId: 1, releaseDate: null })]);

      expect(harness.imports.all()).toEqual([movie(1)]);

      harness.repository.addCatalogTitle(movie(1), MovieStatus.PLANNED);
      await harness.service.recordTitleSynced(movie(1));

      expect(events()).toEqual([expect.objectContaining({ ...movie(1), occurredAt: NEXT_DAY })]);
      expect(harness.notifier.requests).toEqual([]);
    });
  });

  describe('recordTitleSynced', () => {
    it('is idempotent and stops asking once the events are notified', async () => {
      await baseline();
      await syncWith([tmdbCreditOf({ titleTmdbId: 1, releaseDate: null })]);
      harness.repository.addCatalogTitle(movie(1), MovieStatus.PLANNED);

      await harness.service.recordTitleSynced(movie(1));
      credits.ledger.markAllNotified(NEXT_DAY);
      await harness.service.recordTitleSynced(movie(1));

      expect(events()).toHaveLength(1);
      expect(harness.notifier.requests).toEqual([movie(1)]);
    });

    it('does not ask to notify about events older than every follow', async () => {
      harness.repository.follows.length = 0;
      await baseline();
      harness.repository.addCatalogTitle(movie(1), MovieStatus.PLANNED);
      await syncWith([tmdbCreditOf({ titleTmdbId: 1, releaseDate: FUTURE })]);
      harness.repository.follow(PERSON_ID, addUtcDays(NEXT_DAY, 1));

      await harness.service.recordTitleSynced(movie(1));

      expect(harness.notifier.requests).toEqual([]);
    });

    it('stops asking to notify about events older than the notify window', async () => {
      await baseline();
      harness.repository.addCatalogTitle(movie(1), MovieStatus.PLANNED);
      await syncWith([tmdbCreditOf({ titleTmdbId: 1, releaseDate: FUTURE })]);
      now = addUtcDays(NEXT_DAY, PERSON_WORK_NOTIFY_WINDOW_DAYS + 1);
      const requested = harness.notifier.requests.length;

      await harness.service.recordTitleSynced(movie(1));
      await syncWith([tmdbCreditOf({ titleTmdbId: 1, releaseDate: FUTURE })]);

      expect(harness.notifier.requests).toHaveLength(requested);
    });
  });
});
