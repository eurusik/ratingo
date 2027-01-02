import { MediaType } from '@/common/enums/media-type.enum';
import { type PairedTmdbSeasons } from '@/modules/ingestion/domain/models/episode-sources.model';
import {
  type CheckedStill,
  type NormalizedMedia,
  type TitleStill,
} from '@/modules/shared/contracts';

import { TitleStillsSyncService } from './title-stills-sync.service';

const NOW = new Date('2027-01-01T12:00:00Z');
const STILL: TitleStill = { path: '/still.jpg', width: 3840, height: 2160, episode: null };
const PROMO: CheckedStill = { ...STILL, path: '/promo.jpg', excluded: true };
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
  const findChecked = jest.fn().mockResolvedValue(null);
  const movieStills = { fetch: jest.fn().mockResolvedValue([STILL, PROMO]) };
  const showStills = {
    fetch: jest.fn().mockResolvedValue([EPISODE_STILL]),
    collect: jest.fn().mockReturnValue([EPISODE_STILL]),
  };
  const sync = new TitleStillsSyncService(
    { save, findChecked } as never,
    movieStills as never,
    showStills as never,
    { now: () => NOW },
  );
  return { save, findChecked, movieStills, showStills, sync };
}

describe('TitleStillsSyncService', () => {
  it('checks the pictures of a movie that has no list yet', async () => {
    const { save, movieStills, sync } = build();

    await sync.saveFetched(movie([STILL]), 'm-1', null);

    expect(movieStills.fetch).toHaveBeenCalledWith(550);
    expect(save).toHaveBeenCalledWith(
      { mediaItemId: 'm-1', tmdbId: 550, type: MediaType.MOVIE },
      [STILL, PROMO],
      NOW,
    );
  });

  it('checks a movie again when TMDB has a new picture', async () => {
    const { save, findChecked, movieStills, sync } = build();
    findChecked.mockResolvedValue([STILL, PROMO]);

    await sync.saveFetched(movie([STILL, { ...STILL, path: '/new.jpg' }]), 'm-1', null);

    expect(movieStills.fetch).toHaveBeenCalledTimes(1);
    expect(save).toHaveBeenCalledTimes(1);
  });

  it.each([
    ['the same pictures', [STILL, PROMO]],
    ['one picture less', [PROMO]],
    ['no pictures', []],
  ])('does not check a movie again when TMDB has %s', async (_, fromTmdb) => {
    const { save, findChecked, movieStills, sync } = build();
    findChecked.mockResolvedValue([STILL, PROMO]);

    await sync.saveFetched(movie(fromTmdb), 'm-1', null);

    expect(movieStills.fetch).not.toHaveBeenCalled();
    expect(save).not.toHaveBeenCalled();
  });

  it('keeps the stored list when the pictures of a movie could not be checked', async () => {
    const { save, movieStills, sync } = build();
    movieStills.fetch.mockResolvedValueOnce(null);
    await sync.saveFetched(movie([STILL]), 'm-1', null);

    movieStills.fetch.mockRejectedValueOnce(new Error('TMDB picture did not load'));
    await expect(sync.saveFetched(movie([STILL]), 'm-1', null)).resolves.toBeUndefined();

    expect(save).not.toHaveBeenCalled();
  });

  it('keeps the stored stills of a movie when the answer carried none', async () => {
    const { save, movieStills, sync } = build();

    await sync.saveFetched(movie(), 'm-1', null);

    expect(movieStills.fetch).not.toHaveBeenCalled();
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
