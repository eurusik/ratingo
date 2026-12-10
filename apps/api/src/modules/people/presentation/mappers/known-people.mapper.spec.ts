import { MediaType } from '@/common/enums/media-type.enum';

import { toKnownPeopleResponseDto } from './known-people.mapper';

describe('toKnownPeopleResponseDto', () => {
  it('serves the TMDB id and the titles without internal ids', () => {
    expect(
      toKnownPeopleResponseDto([
        {
          personTmdbId: 7,
          inCast: false,
          inCrew: true,
          titles: [
            {
              mediaItemId: 'm-1',
              type: MediaType.SHOW,
              slug: 'vedmid',
              title: 'Ведмідь',
              posterPath: '/b.jpg',
            },
          ],
        },
      ]),
    ).toEqual({
      people: [
        {
          tmdbId: 7,
          inCast: false,
          inCrew: true,
          titles: [
            { type: MediaType.SHOW, slug: 'vedmid', title: 'Ведмідь', posterPath: '/b.jpg' },
          ],
        },
      ],
    });
  });
});
