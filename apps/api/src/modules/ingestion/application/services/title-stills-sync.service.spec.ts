import { MediaType } from '@/common/enums/media-type.enum';
import { type NormalizedMedia, type TitleStill } from '@/modules/shared/contracts';

import { TitleStillsSyncService } from './title-stills-sync.service';

const NOW = new Date('2027-01-01T12:00:00Z');
const STILL = { path: '/still.jpg', width: 3840, height: 2160 };
const TITLE = { mediaItemId: 'm-1', tmdbId: 550, type: MediaType.MOVIE };

const fetched = (stills?: TitleStill[]) =>
  ({ type: MediaType.MOVIE, externalIds: { tmdbId: 550 }, stills }) as NormalizedMedia;

function build() {
  const save = jest.fn().mockResolvedValue(undefined);
  return { save, sync: new TitleStillsSyncService({ save } as never, { now: () => NOW }) };
}

describe('TitleStillsSyncService', () => {
  it.each([[[STILL]], [[]]])('saves the stills that came with the title: %j', async (stills) => {
    const { save, sync } = build();

    await sync.saveFetched(fetched(stills), 'm-1');

    expect(save).toHaveBeenCalledWith(TITLE, stills, NOW);
  });

  it('keeps the stored stills when the answer carried none', async () => {
    const { save, sync } = build();

    await sync.saveFetched(fetched(), 'm-1');

    expect(save).not.toHaveBeenCalled();
  });

  it('has nowhere to save when the title is not in the catalog', async () => {
    const { save, sync } = build();

    await sync.saveFetched(fetched([STILL]), undefined);

    expect(save).not.toHaveBeenCalled();
  });

  it('does not fail the sync when saving fails', async () => {
    const { save, sync } = build();
    save.mockRejectedValue(new Error('no space left'));

    await expect(sync.saveFetched(fetched([STILL]), 'm-1')).resolves.toBeUndefined();
  });
});
