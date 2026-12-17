import { MediaType } from '@/common/enums/media-type.enum';

import { CREDIT_GROUP } from '@/modules/people/domain/constants/credit-group';
import { LIBRARY_STATE } from '@/modules/people/domain/constants/person-library.constants';
import { type IPersonFollowRepository } from '@/modules/people/domain/repositories/person-follow.repository.interface';
import { type IPersonLibraryRepository } from '@/modules/people/domain/repositories/person-library.repository.interface';
import { libraryCredit } from '@/modules/people/domain/testing/person-library-fixtures.testing';
import { PersonNotFoundException } from '../exceptions/person-not-found.exception';

import { PersonProgressService } from './person-progress.service';

const NOW = new Date('2026-12-09T15:30:00.000Z');

describe('PersonProgressService', () => {
  let follows: jest.Mocked<IPersonFollowRepository>;
  let library: jest.Mocked<IPersonLibraryRepository>;
  let service: PersonProgressService;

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
    service = new PersonProgressService(follows, library, { now: () => NOW });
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
});
