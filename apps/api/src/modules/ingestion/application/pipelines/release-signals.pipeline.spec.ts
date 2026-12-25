import { Logger } from '@nestjs/common';

import { ReleaseSignalsPipeline } from './release-signals.pipeline';

const NOW = new Date('2026-12-25T08:15:00Z');
const PREMIERE = {
  tmdbId: 224377,
  season: 1,
  episode: 1,
  airDate: new Date('2026-12-25T12:00:00Z'),
  airDateDayOnly: true,
};

describe('ReleaseSignalsPipeline', () => {
  const subscriptions = { findTrackedShowTmdbIds: jest.fn() };
  const airingEpisodes = { findFirstOfEachRelease: jest.fn() };
  const trakt = { getEpisodeActivity: jest.fn() };
  const pipeline = new ReleaseSignalsPipeline(
    subscriptions as never,
    airingEpisodes,
    trakt as never,
    { now: () => NOW },
  );
  let log: jest.SpyInstance;
  let warn: jest.SpyInstance;

  beforeEach(() => {
    jest.resetAllMocks();
    log = jest.spyOn(Logger.prototype, 'log').mockImplementation();
    warn = jest.spyOn(Logger.prototype, 'warn').mockImplementation();
    subscriptions.findTrackedShowTmdbIds.mockResolvedValue([224377]);
    airingEpisodes.findFirstOfEachRelease.mockResolvedValue([PREMIERE]);
  });

  afterEach(() => jest.restoreAllMocks());

  it('logs the activity of tracked episodes airing within a day of now', async () => {
    trakt.getEpisodeActivity.mockResolvedValue({ watchingNow: 27, watchers: 40, plays: 41 });

    await pipeline.sample();

    expect(airingEpisodes.findFirstOfEachRelease).toHaveBeenCalledWith(
      expect.objectContaining({
        tmdbIds: [224377],
        from: new Date('2026-12-24T08:15:00Z'),
        to: new Date('2026-12-26T08:15:00Z'),
      }),
    );
    expect(log).toHaveBeenCalledWith({
      message: 'release_signals.sampled',
      tmdbId: 224377,
      episodeKey: 'S1E1',
      airDate: '2026-12-25T12:00:00.000Z',
      airDateDayOnly: true,
      minutesSinceAirDate: -225,
      watchingNow: 27,
      watchers: 40,
      plays: 41,
    });
  });

  it('logs a failed sample with its reason and goes on to the next episode', async () => {
    airingEpisodes.findFirstOfEachRelease.mockResolvedValue([
      PREMIERE,
      { ...PREMIERE, tmdbId: 1399 },
    ]);
    trakt.getEpisodeActivity
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce({ watchingNow: 0, watchers: 0, plays: 0 });

    await pipeline.sample();

    expect(warn).toHaveBeenCalledWith(
      expect.objectContaining({ tmdbId: 224377, reason: 'trakt_activity_unavailable' }),
    );
    expect(log).toHaveBeenCalledWith(
      expect.objectContaining({ message: 'release_signals.finished', sampled: 1, failed: 1 }),
    );
  });
});
