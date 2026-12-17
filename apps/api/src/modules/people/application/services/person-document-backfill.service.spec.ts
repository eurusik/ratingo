import { utcDateFromDayId } from '@/common/utils/date.util';
import {
  PEOPLE_DOCS_READ_MODE,
  PERSON_DOC_BACKFILL_BATCH_SIZE,
  PERSON_DOC_BACKFILL_OUTCOME,
} from '@/modules/people/domain/constants/person-document.constants';
import { type PersonCredit } from '@/modules/people/domain/entities/person-credit';
import { type PersonDocumentProfile } from '@/modules/people/domain/entities/person-document';
import { personDocumentOf } from '@/modules/people/domain/policies/person-document.policy';
import {
  InMemoryPersonCreditRepository,
  InMemoryPersonRepository,
  storedPersonOf,
} from '@/modules/people/testing/people-fakes.testing';
import {
  InMemoryPersonDocumentRepository,
  peopleDocsSettingsOf,
  RecordingPersonDocumentMetrics,
} from '@/modules/people/testing/person-document-fakes.testing';
import { MediaType } from '@/common/enums/media-type.enum';

import { PersonDocumentBackfillService } from './person-document-backfill.service';

const SYNCED_AT = utcDateFromDayId('20261201');

const FRESH_PROFILE: PersonDocumentProfile = {
  biography: 'Fresh',
  biographyLanguage: null,
  biographySource: null,
  biographySourceUrl: null,
  alsoKnownAs: [],
  knownForDepartment: null,
  birthday: null,
  deathday: null,
  placeOfBirth: null,
};

function creditOf(titleTmdbId: number, isBaseline: boolean): PersonCredit {
  return {
    mediaType: MediaType.MOVIE,
    titleTmdbId,
    creditGroups: ['acting'],
    jobs: [],
    character: 'Hero',
    title: `Title ${titleTmdbId}`,
    originalTitle: null,
    posterPath: null,
    releaseDate: null,
    episodeCount: null,
    billingOrder: 0,
    genreIds: [],
    voteCount: 10,
    voteAverage: 7,
    popularity: 1,
    knownForRank: null,
    isBaseline,
  };
}

describe('PersonDocumentBackfillService', () => {
  let people: InMemoryPersonRepository;
  let credits: InMemoryPersonCreditRepository;
  let documents: InMemoryPersonDocumentRepository;
  let metrics: RecordingPersonDocumentMetrics;
  let service: PersonDocumentBackfillService;
  let cursors: string[];

  const cursorFrom = (afterPersonId: string | null) => ({
    afterPersonId,
    saveCursor: async (id: string) => {
      cursors.push(id);
    },
  });

  function addPerson(
    tmdbId: number,
    rows: PersonCredit[],
    creditsSyncedAt: Date | null = SYNCED_AT,
  ) {
    const person = storedPersonOf({
      tmdbId,
      id: `person-${String(tmdbId).padStart(4, '0')}`,
      biography: `Bio ${tmdbId}`,
      creditsSyncedAt,
      detailsSyncedAt: SYNCED_AT,
    });
    people.people.set(tmdbId, person);
    credits.credits.set(person.id, rows);
  }

  beforeEach(() => {
    people = new InMemoryPersonRepository();
    credits = new InMemoryPersonCreditRepository(people);
    documents = new InMemoryPersonDocumentRepository();
    metrics = new RecordingPersonDocumentMetrics();
    service = new PersonDocumentBackfillService(
      credits,
      documents,
      metrics,
      peopleDocsSettingsOf(),
    );
    cursors = [];
  });

  it('builds a document from the rows with the real sync time and keeps baseline flags', async () => {
    addPerson(1, [creditOf(20, false), creditOf(10, true)]);

    const result = await service.backfill(cursorFrom(null));

    expect(result).toEqual({ people: 1, written: 1, tooLarge: 0 });
    const stored = await documents.find(1);
    expect(stored?.fetchedAt).toEqual(SYNCED_AT);
    expect(stored?.document.profile.biography).toBe('Bio 1');
    expect(
      stored?.document.credits.map((credit) => [credit.titleTmdbId, credit.isBaseline]),
    ).toEqual([
      [10, true],
      [20, false],
    ]);
    expect(metrics.backfill.get(PERSON_DOC_BACKFILL_OUTCOME.WRITTEN)).toBe(1);
  });

  it('skips people whose credits were never synced, were evicted or live only in a document', async () => {
    addPerson(1, [], null);
    addPerson(2, []);

    await expect(service.backfill(cursorFrom(null))).resolves.toEqual({
      people: 0,
      written: 0,
      tooLarge: 0,
    });
    expect(documents.documents.size).toBe(0);
  });

  it('walks every batch, saves the cursor after each and resumes from it', async () => {
    const total = PERSON_DOC_BACKFILL_BATCH_SIZE + 3;
    for (let tmdbId = 1; tmdbId <= total; tmdbId += 1) {
      addPerson(tmdbId, [creditOf(tmdbId, true)]);
    }

    const first = await service.backfill(cursorFrom(null));

    expect(first.people).toBe(total);
    expect(cursors).toEqual([
      `person-${String(PERSON_DOC_BACKFILL_BATCH_SIZE).padStart(4, '0')}`,
      `person-${String(total).padStart(4, '0')}`,
    ]);

    documents.documents.clear();
    const resumed = await service.backfill(cursorFrom(cursors[0]));
    expect(resumed.people).toBe(3);
    expect([...documents.documents.keys()].sort((a, b) => a - b)).toEqual([
      total - 2,
      total - 1,
      total,
    ]);
  });

  it('never replaces a document a sync wrote, even one dated the same as the rows', async () => {
    addPerson(1, [creditOf(10, true)]);
    const fromSync = personDocumentOf(FRESH_PROFILE, [creditOf(10, true), creditOf(11, false)]);
    await documents.save({ tmdbId: 1, document: fromSync, fetchedAt: SYNCED_AT });

    const result = await service.backfill(cursorFrom(null));

    expect(result.written).toBe(0);
    expect((await documents.find(1))?.document).toEqual(fromSync);
  });

  it('counts documents over the size guard and goes on', async () => {
    addPerson(1, [creditOf(10, true)]);
    addPerson(2, [creditOf(10, true)]);
    documents.tooLarge.add(2);

    const result = await service.backfill(cursorFrom(null));

    expect(result).toEqual({ people: 2, written: 1, tooLarge: 1 });
    expect(metrics.backfill.get(PERSON_DOC_BACKFILL_OUTCOME.TOO_LARGE)).toBe(1);
  });

  it('does nothing while pages are read from documents, so stale rows never become documents', async () => {
    addPerson(1, [creditOf(10, true)]);
    const reading = new PersonDocumentBackfillService(
      credits,
      documents,
      metrics,
      peopleDocsSettingsOf({ readMode: PEOPLE_DOCS_READ_MODE.ON }),
    );

    await expect(reading.backfill(cursorFrom(null))).resolves.toEqual({
      people: 0,
      written: 0,
      tooLarge: 0,
    });
    expect(documents.documents.size).toBe(0);
  });
});
