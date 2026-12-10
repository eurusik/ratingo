import { MediaType } from '@/common/enums/media-type.enum';
import { MovieNotFoundError, ShowNotFoundError } from '@/modules/catalog/domain/errors';
import {
  castCredit,
  crewCredit,
} from '@/modules/catalog/domain/testing/title-credits-fixtures.testing';
import { type TitleCreditsRecord } from '@/modules/catalog/domain/types/title-credits.types';

import { TitleCreditsService } from './title-credits.service';

function service(record: TitleCreditsRecord | null) {
  const repository = {
    findBySlug: jest.fn().mockResolvedValue(record),
    replace: jest.fn(),
    store: jest.fn(),
  };
  const creditsRefresh = { requestWhenMissing: jest.fn().mockResolvedValue(undefined) };
  return {
    repository,
    creditsRefresh,
    titleCredits: new TitleCreditsService(repository, creditsRefresh as never),
  };
}

const record: TitleCreditsRecord = {
  mediaItemId: 'media-1',
  fullCreditsStored: true,
  totalEpisodes: 10,
  credits: {
    cast: [
      castCredit({ tmdbId: 1, position: 0, episodeCount: 10 }),
      castCredit({ tmdbId: 2, position: 1, billingOrder: 1, episodeCount: 1 }),
    ],
    crew: [
      crewCredit({ tmdbId: 1, position: 0, job: 'Director' }),
      crewCredit({ tmdbId: 3, position: 1, job: 'Producer', department: 'Production' }),
    ],
  },
};

describe('TitleCreditsService', () => {
  it('groups a movie cast with both counts', async () => {
    const { repository, titleCredits } = service(record);

    const page = await titleCredits.getMovieCast('dune');

    expect(repository.findBySlug).toHaveBeenCalledWith(MediaType.MOVIE, 'dune');
    expect(page).toMatchObject({ castCount: 2, crewCount: 2, other: [] });
    expect(page.main.map((entry) => entry.tmdbId)).toEqual([1, 2]);
  });

  it('groups a show cast by the episodes of the show', async () => {
    const page = await service(record).titleCredits.getShowCast('severance');

    expect(page.main.map((entry) => entry.tmdbId)).toEqual([1]);
    expect(page.guest.map((entry) => entry.tmdbId)).toEqual([2]);
  });

  it('groups the crew of either title type', async () => {
    const page = await service(record).titleCredits.getCrew(MediaType.SHOW, 'severance');

    expect(page.keyPeople.map((entry) => entry.tmdbId)).toEqual([1]);
    expect(page.producers.map((entry) => entry.tmdbId)).toEqual([3]);
  });

  it('asks for the full credits of the title it serves', async () => {
    const { creditsRefresh, titleCredits } = service(record);

    await titleCredits.getCrew(MediaType.MOVIE, 'dune');

    expect(creditsRefresh.requestWhenMissing).toHaveBeenCalledWith(record);
  });

  it('throws the not-found error of the title type', async () => {
    await expect(service(null).titleCredits.getMovieCast('x')).rejects.toBeInstanceOf(
      MovieNotFoundError,
    );
    await expect(service(null).titleCredits.getCrew(MediaType.SHOW, 'x')).rejects.toBeInstanceOf(
      ShowNotFoundError,
    );
  });

  it('asks for nothing when the title is missing', async () => {
    const { creditsRefresh, titleCredits } = service(null);

    await expect(titleCredits.getMovieCast('x')).rejects.toBeInstanceOf(MovieNotFoundError);
    expect(creditsRefresh.requestWhenMissing).not.toHaveBeenCalled();
  });
});
