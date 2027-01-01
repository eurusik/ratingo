import { MediaType } from '@/common/enums/media-type.enum';
import { MovieNotFoundError, ShowNotFoundError } from '@/modules/catalog/domain/errors';
import { type TitleStill } from '@/modules/shared/contracts';

import { TitleStillsService } from './title-stills.service';

const STILL = { path: '/still.jpg', width: 3840, height: 2160, episode: null };

function service(stills: TitleStill[] | null) {
  const findVisibleBySlug = jest.fn().mockResolvedValue(stills);
  return { findVisibleBySlug, titleStills: new TitleStillsService({ findVisibleBySlug } as never) };
}

describe('TitleStillsService', () => {
  it('returns every visible still with their count', async () => {
    const { findVisibleBySlug, titleStills } = service([STILL]);

    await expect(titleStills.getStills(MediaType.MOVIE, 'dune')).resolves.toEqual({
      total: 1,
      items: [STILL],
    });
    expect(findVisibleBySlug).toHaveBeenCalledWith(MediaType.MOVIE, 'dune');
  });

  it('returns an empty list for a title without stills', async () => {
    await expect(service([]).titleStills.getStills(MediaType.SHOW, 'dark')).resolves.toEqual({
      total: 0,
      items: [],
    });
  });

  it.each([
    [MediaType.MOVIE, MovieNotFoundError],
    [MediaType.SHOW, ShowNotFoundError],
  ])('says that the %s is missing', async (type, error) => {
    await expect(service(null).titleStills.getStills(type, 'nothing')).rejects.toThrow(error);
  });
});
