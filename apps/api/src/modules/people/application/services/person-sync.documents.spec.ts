import { MediaType } from '@/common/enums/media-type.enum';
import { utcDateFromDayId } from '@/common/utils/date.util';
import {
  PEOPLE_DOCS_READ_MODE,
  PERSON_DOCUMENT_WRITE_OUTCOME,
  type PeopleDocsReadMode,
} from '@/modules/people/domain/constants/person-document.constants';
import { MovieStatus } from '@/common/enums/movie-status.enum';
import { type IClockPort } from '@/modules/shared/clock';
import { PERSON_FETCH_MODE } from '@/modules/shared/contracts';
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
  InMemoryFollowedPeople,
  InMemoryPersonDocumentRepository,
  peopleDocsSettingsOf,
  personSyncServiceOf,
  RecordingPersonDocumentMetrics,
} from '@/modules/people/testing/person-document-fakes.testing';
import {
  workEventHarnessOf,
  type WorkEventHarness,
} from '@/modules/people/testing/work-event-fakes.testing';

import { type PersonSyncService } from './person-sync.service';

const TMDB_ID = 17419;
const PERSON_ID = `person-${TMDB_ID}`;
const FIRST_DAY = utcDateFromDayId('20261208');
const SECOND_DAY = utcDateFromDayId('20261209');
const FUTURE = '2027-06-01';

describe('PersonSyncService with person documents', () => {
  let now: Date;
  let metadata: FakePersonMetadata;
  let people: InMemoryPersonRepository;
  let credits: InMemoryPersonCreditRepository;
  let documents: InMemoryPersonDocumentRepository;
  let followedPeople: InMemoryFollowedPeople;
  let metrics: RecordingPersonDocumentMetrics;
  let harness: WorkEventHarness;

  const clock: IClockPort = { now: () => now };

  function serviceIn(readMode: PeopleDocsReadMode): PersonSyncService {
    return personSyncServiceOf({
      metadata,
      people,
      credits,
      clock,
      workEvents: harness.service,
      biographies: personBiographiesOf(people, clock),
      documents,
      followedPeople,
      metrics,
      settings: peopleDocsSettingsOf({ readMode }),
    });
  }

  async function syncAt(
    day: Date,
    service: PersonSyncService,
    titles: number[],
    releaseDate?: string | null,
  ) {
    now = day;
    metadata.answer(
      TMDB_ID,
      tmdbPersonOf(
        TMDB_ID,
        titles.map((titleTmdbId) =>
          tmdbCreditOf({ titleTmdbId, ...(releaseDate === undefined ? {} : { releaseDate }) }),
        ),
      ),
    );
    return service.syncPerson(TMDB_ID, PERSON_FETCH_MODE.BACKGROUND);
  }

  beforeEach(() => {
    metadata = new FakePersonMetadata();
    people = new InMemoryPersonRepository();
    credits = new InMemoryPersonCreditRepository(people);
    documents = new InMemoryPersonDocumentRepository();
    followedPeople = new InMemoryFollowedPeople();
    metrics = new RecordingPersonDocumentMetrics();
    now = FIRST_DAY;
    harness = workEventHarnessOf(people, credits, clock);
    people.people.set(TMDB_ID, storedPersonOf({ tmdbId: TMDB_ID }));
  });

  describe.each([PEOPLE_DOCS_READ_MODE.OFF, PEOPLE_DOCS_READ_MODE.SHADOW])(
    'with reads %s',
    (mode) => {
      it('writes rows as before and a document with the same credits', async () => {
        const service = serviceIn(mode);
        await syncAt(FIRST_DAY, service, [1, 2]);
        await syncAt(SECOND_DAY, service, [1, 3]);

        const rows = await credits.findByPerson(PERSON_ID);
        const stored = await documents.find(TMDB_ID);
        expect(stored?.document.credits).toEqual(
          [...rows].sort((a, b) => a.titleTmdbId - b.titleTmdbId),
        );
        expect(stored?.document.profile).toMatchObject({
          biography: 'Біографія',
          birthday: '1970-01-01',
        });
        expect(stored?.fetchedAt).toEqual(SECOND_DAY);
        expect(metrics.writes).toEqual([
          PERSON_DOCUMENT_WRITE_OUTCOME.SAVED,
          PERSON_DOCUMENT_WRITE_OUTCOME.SAVED,
        ]);
      });

      it('keeps the sync when the document cannot be written', async () => {
        documents.failure = new Error('db down');

        const result = await syncAt(FIRST_DAY, serviceIn(mode), [1]);

        expect(result.person).toMatchObject({ creditsSyncedAt: FIRST_DAY, baselineAt: FIRST_DAY });
        expect(await credits.findByPerson(PERSON_ID)).toHaveLength(1);
        expect(metrics.writes).toEqual([PERSON_DOCUMENT_WRITE_OUTCOME.FAILED]);
      });

      it('starts a missing document from the rows, so baseline flags carry over', async () => {
        const service = serviceIn(mode);
        await syncAt(FIRST_DAY, service, [1]);
        await syncAt(SECOND_DAY, service, [1, 2], null);
        documents.documents.clear();

        await syncAt(utcDateFromDayId('20261210'), service, [1, 2], null);

        const flags = (await documents.find(TMDB_ID))?.document.credits.map((credit) => [
          credit.titleTmdbId,
          credit.isBaseline,
        ]);
        expect(flags).toEqual([
          [1, true],
          [2, false],
        ]);
      });
    },
  );

  describe('with reads on', () => {
    it('keeps only the document for a person nobody follows', async () => {
      const service = serviceIn(PEOPLE_DOCS_READ_MODE.ON);

      const first = await syncAt(FIRST_DAY, service, [1, 2]);
      await syncAt(SECOND_DAY, service, [1, 2, 3], null);

      expect(await credits.findByPerson(PERSON_ID)).toEqual([]);
      expect(first.person).toMatchObject({ creditsSyncedAt: FIRST_DAY, baselineAt: null });
      expect(people.byId(PERSON_ID)).toMatchObject({
        creditsSyncedAt: SECOND_DAY,
        baselineAt: null,
      });
      const flags = (await documents.find(TMDB_ID))?.document.credits.map((credit) => [
        credit.titleTmdbId,
        credit.isBaseline,
      ]);
      expect(flags).toEqual([
        [1, true],
        [2, true],
        [3, false],
      ]);
    });

    it('announces new work only for followed people', async () => {
      harness.repository.addCatalogTitle(
        { mediaType: MediaType.MOVIE, titleTmdbId: 9 },
        MovieStatus.POST_PRODUCTION,
      );
      const unfollowed = serviceIn(PEOPLE_DOCS_READ_MODE.ON);
      await syncAt(FIRST_DAY, unfollowed, [1]);
      await syncAt(SECOND_DAY, unfollowed, [1, 9], FUTURE);

      expect(credits.ledger.events).toEqual([]);

      followedPeople.followed.add(PERSON_ID);
      harness.repository.follow(PERSON_ID, FIRST_DAY);
      const followed = serviceIn(PEOPLE_DOCS_READ_MODE.ON);
      await syncAt(utcDateFromDayId('20261210'), followed, [1]);
      await syncAt(utcDateFromDayId('20261211'), followed, [1, 9], FUTURE);

      expect(credits.ledger.events).toEqual([
        expect.objectContaining({ personId: PERSON_ID, titleTmdbId: 9 }),
      ]);
    });

    it('fails the sync without advancing it when the only copy cannot be written', async () => {
      documents.failure = new Error('db down');

      await expect(syncAt(FIRST_DAY, serviceIn(PEOPLE_DOCS_READ_MODE.ON), [1])).rejects.toThrow(
        'db down',
      );

      expect(people.people.get(TMDB_ID)).toMatchObject({
        creditsSyncedAt: null,
        baselineAt: null,
        syncFailCount: 1,
      });
      expect(credits.appliedDiffs).toEqual([]);
      expect(metrics.writes).toEqual([PERSON_DOCUMENT_WRITE_OUTCOME.FAILED]);
    });

    it('keeps rows, without new-work events, for a document over the size guard', async () => {
      await documents.save({
        tmdbId: TMDB_ID,
        document: { profile: {} as never, credits: [] },
        fetchedAt: FIRST_DAY,
      });
      documents.tooLarge.add(TMDB_ID);
      const service = serviceIn(PEOPLE_DOCS_READ_MODE.ON);

      const first = await syncAt(FIRST_DAY, service, [1]);
      await syncAt(SECOND_DAY, service, [1, 9], FUTURE);

      expect((await credits.findByPerson(PERSON_ID)).map((credit) => credit.titleTmdbId)).toEqual([
        1, 9,
      ]);
      expect(first.person).toMatchObject({ baselineAt: FIRST_DAY });
      expect(credits.ledger.events).toEqual([]);
      expect(await documents.find(TMDB_ID)).toBeNull();
      expect(metrics.writes).toEqual([
        PERSON_DOCUMENT_WRITE_OUTCOME.TOO_LARGE,
        PERSON_DOCUMENT_WRITE_OUTCOME.TOO_LARGE,
      ]);
    });

    it('keeps rows and the document for a followed person', async () => {
      followedPeople.followed.add(PERSON_ID);

      await syncAt(FIRST_DAY, serviceIn(PEOPLE_DOCS_READ_MODE.ON), [1, 2]);

      expect(await credits.findByPerson(PERSON_ID)).toHaveLength(2);
      expect((await documents.find(TMDB_ID))?.document.credits).toHaveLength(2);
    });
  });
});
