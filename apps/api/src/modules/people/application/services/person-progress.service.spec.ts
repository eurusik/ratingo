import { MediaType } from '@/common/enums/media-type.enum';

import { CREDIT_GROUP } from '@/modules/people/domain/constants/credit-group';
import { LIBRARY_STATE } from '@/modules/people/domain/constants/person-library.constants';
import { type IPersonFollowRepository } from '@/modules/people/domain/repositories/person-follow.repository.interface';
import { type IPersonLibraryRepository } from '@/modules/people/domain/repositories/person-library.repository.interface';
import { libraryCredit } from '@/modules/people/domain/testing/person-library-fixtures.testing';
import { PersonNotFoundException } from '../exceptions/person-not-found.exception';

import {
  PEOPLE_DOCS_READ_MODE,
  type PeopleDocsReadMode,
} from '@/modules/people/domain/constants/person-document.constants';
import { type PersonCredit } from '@/modules/people/domain/entities/person-credit';
import {
  InMemoryPersonDocumentRepository,
  peopleDocsSettingsOf,
  RecordingPersonDocumentMetrics,
} from '@/modules/people/testing/person-document-fakes.testing';

import { computePersonProgress } from '@/modules/people/domain/policies/person-progress.policy';

import { PersonDocShadowService } from './person-doc-shadow.service';
import { PersonFilmographyReader } from './person-filmography.reader';
import { PersonProgressService } from './person-progress.service';

const NOW = new Date('2026-12-09T15:30:00.000Z');

describe('PersonProgressService', () => {
  let follows: jest.Mocked<IPersonFollowRepository>;
  let library: jest.Mocked<IPersonLibraryRepository>;
  let service: PersonProgressService;
  let documents: InMemoryPersonDocumentRepository;
  let catalog: { findTitles: jest.Mock; findLibraryTitles: jest.Mock };
  let metrics: RecordingPersonDocumentMetrics;
  let titleCredits: { findCreditedIdentity: jest.Mock };

  const serviceIn = (readMode: PeopleDocsReadMode) => {
    const settings = peopleDocsSettingsOf({ readMode, shadowSample: 1 });
    return new PersonProgressService(
      follows,
      library,
      { now: () => NOW },
      documents,
      new PersonFilmographyReader({} as never, catalog),
      new PersonDocShadowService(settings, metrics, () => 0),
      settings,
      { findIdentityWithoutRow: titleCredits.findCreditedIdentity } as never,
    );
  };

  beforeEach(() => {
    follows = {
      findPersonRef: jest.fn().mockResolvedValue({
        personId: 'person-1',
        tmdbId: 10,
        knownForDepartment: 'Acting',
        baselineAt: NOW,
      }),
      isFollowed: jest.fn().mockResolvedValue(false),
      upsert: jest.fn(),
      remove: jest.fn(),
      findPage: jest.fn(),
      findSettings: jest.fn(),
      findTmdbIds: jest.fn(),
    };
    library = {
      findCredits: jest.fn().mockResolvedValue([]),
      findSummaries: jest.fn(),
      findUpcomingCandidates: jest.fn(),
    };
    documents = new InMemoryPersonDocumentRepository();
    catalog = { findTitles: jest.fn(), findLibraryTitles: jest.fn().mockResolvedValue(new Map()) };
    metrics = new RecordingPersonDocumentMetrics();
    titleCredits = { findCreditedIdentity: jest.fn().mockResolvedValue(null) };
    service = serviceIn(PEOPLE_DOCS_READ_MODE.OFF);
  });

  it('computes progress from the credits of the person for the user', async () => {
    library.findCredits.mockResolvedValue([
      libraryCredit({ titleTmdbId: 1, state: LIBRARY_STATE.COMPLETED }),
      libraryCredit({ titleTmdbId: 2, mediaType: MediaType.SHOW, state: LIBRARY_STATE.CAUGHT_UP }),
      libraryCredit({ titleTmdbId: 3, mediaType: MediaType.SHOW, state: LIBRARY_STATE.WATCHING }),
      libraryCredit({ titleTmdbId: 4, catalogTitle: null }),
    ]);

    const progress = await service.getProgress('user-1', 10);

    expect(library.findCredits).toHaveBeenCalledWith('user-1', 'person-1');
    expect(progress.groups).toEqual([
      { group: CREDIT_GROUP.ACTING, seen: 2, inProgress: 1, total: 4, inCatalog: 3 },
    ]);
    expect(progress.mainGroup).toBe(CREDIT_GROUP.ACTING);
    expect(progress.nextToWatch?.titleTmdbId).toBe(3);
  });

  it('rejects an unknown person', async () => {
    follows.findPersonRef.mockResolvedValue(null);

    await expect(service.getProgress('user-1', 99)).rejects.toBeInstanceOf(PersonNotFoundException);
    expect(library.findCredits).not.toHaveBeenCalled();
  });

  it('gives a credited person without a people row the empty progress a stub had', async () => {
    follows.findPersonRef.mockResolvedValue(null);
    titleCredits.findCreditedIdentity.mockResolvedValue({
      tmdbId: 99,
      name: 'Never Opened',
      profilePath: null,
    });

    const progress = await service.getProgress('user-1', 99);

    expect(progress).toEqual(computePersonProgress([], null, '2026-12-09'));
    expect(library.findCredits).not.toHaveBeenCalled();
  });

  describe('with person documents', () => {
    const credit = (titleTmdbId: number): PersonCredit => ({
      mediaType: MediaType.MOVIE,
      titleTmdbId,
      creditGroups: [CREDIT_GROUP.ACTING],
      jobs: [],
      character: 'Hero',
      title: `T${titleTmdbId}`,
      originalTitle: null,
      posterPath: null,
      releaseDate: '2020-01-01',
      episodeCount: null,
      billingOrder: 0,
      genreIds: [],
      voteCount: 10,
      voteAverage: 7,
      popularity: 1,
      knownForRank: null,
      isBaseline: true,
    });

    beforeEach(() => {
      documents.documents.set(10, {
        tmdbId: 10,
        fetchedAt: NOW,
        document: {
          profile: {
            biography: null,
            biographyLanguage: null,
            biographySource: null,
            biographySourceUrl: null,
            alsoKnownAs: [],
            knownForDepartment: 'Acting',
            birthday: null,
            deathday: null,
            placeOfBirth: null,
          },
          credits: [credit(1), credit(2)],
        },
      });
      catalog.findLibraryTitles.mockResolvedValue(
        new Map([
          [
            'movie_1',
            {
              mediaItemId: 'm1',
              slug: 'one',
              title: 'One',
              posterPath: null,
              releaseDate: '2020-01-01',
              status: 'Released',
              qualityScore: 70,
              ratingImdb: null,
              ratingRottenTomatoes: null,
              isEligible: true,
              state: LIBRARY_STATE.COMPLETED,
            },
          ],
        ]),
      );
    });

    it('reads the document and the viewer library by title when reads are on', async () => {
      const progress = await serviceIn(PEOPLE_DOCS_READ_MODE.ON).getProgress('user-1', 10);

      expect(library.findCredits).not.toHaveBeenCalled();
      expect(catalog.findLibraryTitles).toHaveBeenCalledWith(
        [expect.objectContaining({ titleTmdbId: 1 }), expect.objectContaining({ titleTmdbId: 2 })],
        'user-1',
      );
      expect(progress.groups).toEqual([
        { group: CREDIT_GROUP.ACTING, seen: 1, inProgress: 0, total: 2, inCatalog: 1 },
      ]);
    });

    it('falls back to rows when the person has no document', async () => {
      documents.documents.clear();

      await serviceIn(PEOPLE_DOCS_READ_MODE.ON).getProgress('user-1', 10);

      expect(library.findCredits).toHaveBeenCalledWith('user-1', 'person-1');
    });

    it('answers from rows in shadow mode and compares the document path', async () => {
      library.findCredits.mockResolvedValue([
        libraryCredit({ titleTmdbId: 1, state: LIBRARY_STATE.COMPLETED }),
      ]);

      await serviceIn(PEOPLE_DOCS_READ_MODE.SHADOW).getProgress('user-1', 10);
      await new Promise((resolve) => setImmediate(resolve));

      expect(metrics.shadow).toEqual(['progress:mismatch']);
    });
  });
});
