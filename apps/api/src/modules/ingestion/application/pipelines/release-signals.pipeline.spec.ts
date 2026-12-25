import { Logger } from '@nestjs/common';

import { ReleaseSignalsPipeline } from './release-signals.pipeline';

const NOW = new Date('2026-12-25T08:15:00Z');
const PREMIERE = {
  id: 'episode-1',
  tmdbId: 224377,
  season: 1,
  episode: 1,
  airDate: new Date('2026-12-25T12:00:00Z'),
  airDateDayOnly: true,
};

describe('ReleaseSignalsPipeline', () => {
  const subscriptions = { findTrackedShowTmdbIds: jest.fn() };
  const airingEpisodes = {
    findFirstOfEachRelease: jest.fn(),
    saveReleaseSamples: jest.fn(),
    deleteReleaseSamplesBefore: jest.fn(),
  };
  const trakt = { getEpisodeActivity: jest.fn() };
  const clock = { now: jest.fn() };
  const pipeline = new ReleaseSignalsPipeline(
    subscriptions as never,
    airingEpisodes,
    trakt as never,
    clock,
  );
  let log: jest.SpyInstance;

  beforeEach(() => {
    jest.resetAllMocks();
    clock.now.mockReturnValue(NOW);
    log = jest.spyOn(Logger.prototype, 'log').mockImplementation();
    subscriptions.findTrackedShowTmdbIds.mockResolvedValue([224377]);
    airingEpisodes.findFirstOfEachRelease.mockResolvedValue([PREMIERE]);
  });

  afterEach(() => jest.restoreAllMocks());

  it('saves the activity of tracked episodes airing within a day of now', async () => {
    trakt.getEpisodeActivity.mockResolvedValue({ watchingNow: 27, watchers: 40, plays: 41 });

    await pipeline.sample();

    expect(airingEpisodes.findFirstOfEachRelease).toHaveBeenCalledWith(
      expect.objectContaining({
        tmdbIds: [224377],
        from: new Date('2026-12-24T08:15:00Z'),
        to: new Date('2026-12-26T08:15:00Z'),
      }),
    );
    expect(airingEpisodes.saveReleaseSamples).toHaveBeenCalledWith([
      {
        episodeId: 'episode-1',
        sampledAt: NOW,
        airDate: PREMIERE.airDate,
        airDateDayOnly: true,
        watchingNow: 27,
        watchers: 40,
        plays: 41,
      },
    ]);
  });

  it('samples the releases closest to their air date and stops when the run takes too long', async () => {
    const airingAt = (tmdbId: number, airDate: string) => ({
      ...PREMIERE,
      tmdbId,
      airDate: new Date(airDate),
    });
    airingEpisodes.findFirstOfEachRelease.mockResolvedValue([
      airingAt(1, '2026-12-24T09:00:00Z'),
      airingAt(2, '2026-12-25T08:00:00Z'),
      airingAt(3, '2026-12-25T09:00:00Z'),
    ]);
    const sampledIds: number[] = [];
    trakt.getEpisodeActivity.mockImplementation(({ showTmdbId }: { showTmdbId: number }) => {
      sampledIds.push(showTmdbId);
      if (sampledIds.length === 2) clock.now.mockReturnValue(new Date('2026-12-25T08:21:00Z'));
      return Promise.resolve({ watchingNow: 1, watchers: 1, plays: 1 });
    });

    await pipeline.sample();

    expect(sampledIds).toEqual([2, 3]);
    expect(log).toHaveBeenCalledWith(
      expect.objectContaining({ message: 'release_signals.finished', sampled: 2, skipped: 1 }),
    );
  });

  it('deletes samples older than thirty days even when nothing airs', async () => {
    airingEpisodes.findFirstOfEachRelease.mockResolvedValue([]);

    await pipeline.sample();

    expect(airingEpisodes.deleteReleaseSamplesBefore).toHaveBeenCalledWith(
      new Date('2026-11-25T08:15:00Z'),
    );
  });

  it('saves nothing for a failed sample, counts it and goes on to the next episode', async () => {
    airingEpisodes.findFirstOfEachRelease.mockResolvedValue([
      PREMIERE,
      { ...PREMIERE, id: 'episode-2', tmdbId: 1399 },
    ]);
    trakt.getEpisodeActivity
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce({ watchingNow: 0, watchers: 0, plays: 0 });

    await pipeline.sample();

    expect(airingEpisodes.saveReleaseSamples).toHaveBeenCalledWith([
      expect.objectContaining({ episodeId: 'episode-2' }),
    ]);
    expect(log).toHaveBeenCalledWith(
      expect.objectContaining({ message: 'release_signals.finished', sampled: 1, failed: 1 }),
    );
  });
});
