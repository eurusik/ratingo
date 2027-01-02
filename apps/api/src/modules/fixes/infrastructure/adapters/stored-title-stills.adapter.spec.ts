import { MediaType } from '@/common/enums/media-type.enum';
import { type TitleIdentity } from '@/modules/fixes/domain/entities/title-identity.entity';

import { StoredTitleStillsAdapter } from './stored-title-stills.adapter';

const MOVIE = { type: MediaType.MOVIE, tmdbId: 550 } as TitleIdentity;
const FRAME = { path: '/frame.jpg', width: 1920, height: 1080, episode: null };
const PROMO = { ...FRAME, path: '/promo.jpg', excluded: true };

const listFrom = (document: unknown) =>
  new StoredTitleStillsAdapter({ get: jest.fn().mockResolvedValue(document) } as never).listStills(
    MOVIE,
  );

describe('StoredTitleStillsAdapter', () => {
  it('shows a moderator only frames, without the promo art that was left out', async () => {
    await expect(listFrom({ schemaVersion: 3, body: [PROMO, FRAME] })).resolves.toEqual([FRAME]);
  });

  it.each([
    ['no document', null],
    ['a list nobody checked for promo art', { schemaVersion: 2, body: [FRAME] }],
  ])('has nothing to show with %s', async (_, document) => {
    await expect(listFrom(document)).resolves.toEqual([]);
  });
});
