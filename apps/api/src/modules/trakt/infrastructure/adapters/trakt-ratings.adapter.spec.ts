import { Logger } from '@nestjs/common';

import { TraktRatingsAdapter } from './trakt-ratings.adapter';

const EPISODE = { showTmdbId: 224377, season: 1, episode: 3 };
const PATH = '/shows/77/seasons/1/episodes/3';

describe('TraktRatingsAdapter.getEpisodeActivity', () => {
  let responses: Record<string, unknown>;
  let adapter: TraktRatingsAdapter;

  beforeEach(() => {
    jest.spyOn(Logger.prototype, 'warn').mockImplementation();
    responses = { '/search/tmdb/224377?type=show': [{ show: { ids: { trakt: 77 } } }] };
    adapter = new TraktRatingsAdapter({ clientId: 'id' } as never, {} as never);
    jest
      .spyOn(adapter as never, 'fetch')
      .mockImplementation(((endpoint: string) =>
        endpoint in responses
          ? Promise.resolve(responses[endpoint])
          : Promise.reject(new Error('unavailable'))) as never);
  });

  afterEach(() => jest.restoreAllMocks());

  it('reads the activity of that episode, not of the show', async () => {
    responses[`${PATH}/watching`] = [{ username: 'a' }, { username: 'b' }];
    responses[`${PATH}/stats`] = { watchers: 5, plays: 6 };

    await expect(adapter.getEpisodeActivity(EPISODE)).resolves.toEqual({
      watchingNow: 2,
      watchers: 5,
      plays: 6,
    });
  });

  it('keeps a failed part unknown instead of zero', async () => {
    responses[`${PATH}/watching`] = [];

    await expect(adapter.getEpisodeActivity(EPISODE)).resolves.toEqual({
      watchingNow: 0,
      watchers: null,
      plays: null,
    });
  });

  it('returns null when nothing could be read', async () => {
    await expect(adapter.getEpisodeActivity(EPISODE)).resolves.toBeNull();
  });
});
