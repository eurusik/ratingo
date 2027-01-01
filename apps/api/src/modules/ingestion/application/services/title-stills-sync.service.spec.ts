import { MediaType } from '@/common/enums/media-type.enum';
import { type PairedTmdbSeasons } from '@/modules/ingestion/domain/models/episode-sources.model';
import { type NormalizedMedia, type TitleStill } from '@/modules/shared/contracts';

import { TitleStillsSyncService } from './title-stills-sync.service';

const NOW = new Date('2027-01-01T12:00:00Z');
const STILL: TitleStill = { path: '/still.jpg', width: 3840, height: 2160, episode: null };
const EPISODE_STILL: TitleStill = {
  path: '/episode.jpg',
  width: null,
  height: null,
  episode: { seasonNumber: 1, number: 1 },
};
const SEASONS: PairedTmdbSeasons = { episodes: new Map(), failedSeasons: [], pairs: [] };

const movie = (stills?: TitleStill[]) =>
  ({ type: MediaType.MOVIE, externalIds: { tmdbId: 550 }, stills }) as NormalizedMedia;
const show = { type: MediaType.SHOW, externalIds: { tmdbId: 1399 } } as NormalizedMedia;

function build() {
  const save = jest.fn().mockResolvedValue(undefined);
  const showStills = {
    fetch: jest.fn().mockResolvedValue([EPISODE_STILL]),
    collect: jest.fn().mockReturnValue([EPISODE_STILL]),
  };
  const sync = new TitleStillsSyncService({ save } as never, showStills as never, {
    now: () => NOW,
  });
  return { save, showStills, sync };
}

describe('TitleStillsSyncService', () => {
  it.each([[[STILL]], [[]]])('saves the stills that came with a movie: %j', async (stills) => {
    const { save, sync } = build();

    await sync.saveFetched(movie(stills), 'm-1', null);

    expect(save).toHaveBeenCalledWith(
      { mediaItemId: 'm-1', tmdbId: 550, type: MediaType.MOVIE },
      stills,
      NOW,
    );
  });

  it('keeps the stored stills of a movie when the answer carried none', async () => {
    const { save, sync } = build();

    await sync.saveFetched(movie(), 'm-1', null);

    expect(save).not.toHaveBeenCalled();
  });

  it('takes stills of a show from the seasons the sync already has', async () => {
    const { save, showStills, sync } = build();

    await sync.saveFetched(show, 's-1', SEASONS);

    expect(showStills.collect).toHaveBeenCalledWith(1399, SEASONS);
    expect(showStills.fetch).not.toHaveBeenCalled();
    expect(save).toHaveBeenCalledWith(
      { mediaItemId: 's-1', tmdbId: 1399, type: MediaType.SHOW },
      [EPISODE_STILL],
      NOW,
    );
  });

  it('asks TMDB for the seasons when the sync did not need them', async () => {
    const { save, showStills, sync } = build();

    await sync.saveFetched(show, 's-1', null);

    expect(showStills.fetch).toHaveBeenCalledWith(1399);
    expect(save).toHaveBeenCalledWith(expect.anything(), [EPISODE_STILL], NOW);
  });

  it('asks for nothing when the title is not in the catalog', async () => {
    const { save, showStills, sync } = build();

    await sync.saveFetched(show, undefined, null);

    expect(showStills.fetch).not.toHaveBeenCalled();
    expect(save).not.toHaveBeenCalled();
  });

  it('keeps the stored stills and does not fail the sync when a season is missing', async () => {
    const { save, showStills, sync } = build();
    showStills.collect.mockImplementation(() => {
      throw new Error('season 2 failed');
    });

    await expect(sync.saveFetched(show, 's-1', SEASONS)).resolves.toBeUndefined();

    expect(save).not.toHaveBeenCalled();
  });

  it('does not fail the sync when saving fails', async () => {
    const { save, sync } = build();
    save.mockRejectedValue(new Error('no space left'));

    await expect(sync.saveFetched(movie([STILL]), 'm-1', null)).resolves.toBeUndefined();
  });
});
