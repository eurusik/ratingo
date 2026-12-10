import { MediaType } from '@/common/enums/media-type.enum';
import { utcDateFromDayId } from '@/common/utils/date.util';
import { type IKnownPeopleRepository } from '@/modules/people/domain/repositories/known-people.repository.interface';

import { TitleNotFoundException } from '../exceptions/title-not-found.exception';

import { KnownPeopleService } from './known-people.service';

function repositoryWith(isReady: boolean): jest.Mocked<IKnownPeopleRepository> {
  return {
    isReadyTitle: jest.fn().mockResolvedValue(isReady),
    findMatches: jest.fn().mockResolvedValue([
      {
        personTmdbId: 1,
        inCast: true,
        inCrew: false,
        mediaItemId: 'dune',
        type: MediaType.MOVIE,
        slug: 'dyuna',
        title: 'Дюна',
        posterPath: '/dune.jpg',
        activityAt: utcDateFromDayId('20261101'),
      },
    ]),
  };
}

describe('KnownPeopleService', () => {
  it('throws not found and reads no matches when the title is not ready', async () => {
    const repository = repositoryWith(false);

    await expect(
      new KnownPeopleService(repository).findForTitle('user-1', 'title-1'),
    ).rejects.toBeInstanceOf(TitleNotFoundException);
    expect(repository.findMatches).not.toHaveBeenCalled();
  });

  it('reads the matches of the viewer and picks the known people', async () => {
    const repository = repositoryWith(true);

    const people = await new KnownPeopleService(repository).findForTitle('user-1', 'title-1');

    expect(repository.findMatches).toHaveBeenCalledWith('user-1', 'title-1');
    expect(people).toEqual([
      {
        personTmdbId: 1,
        inCast: true,
        inCrew: false,
        titles: [
          {
            mediaItemId: 'dune',
            type: MediaType.MOVIE,
            slug: 'dyuna',
            title: 'Дюна',
            posterPath: '/dune.jpg',
          },
        ],
      },
    ]);
  });
});
