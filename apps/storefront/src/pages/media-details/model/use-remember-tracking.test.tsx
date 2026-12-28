import { renderHook } from '@testing-library/react';
import { rememberTrackingState, toSeasons } from '@/entities/episode';
import type { WatchStatus } from '@/entities/library';
import type { EpisodesTracker } from '@/widgets/episodes-sheet';
import { useRememberTracking } from './use-remember-tracking';
import { useTitleStatus } from './use-title-status';

jest.mock('@/entities/episode', () => ({
  ...jest.requireActual<object>('@/entities/episode'),
  rememberTrackingState: jest.fn(),
}));
jest.mock('./use-title-status', () => ({ useTitleStatus: jest.fn() }));

const NOW = Date.parse('2026-11-15T12:00:00Z');
const MEDIA = { mediaItemId: 'simpsons-id', type: 'show', slug: 'simpsons' } as const;
const REWATCH = { viewingId: 'second', number: 2, newEpisodeIds: [] };
const seasons = toSeasons([
  {
    number: 1,
    name: 'Season 1',
    episodeCount: 2,
    airDate: '2026-11-01',
    episodes: [
      { id: 'e1', number: 1, title: 'One', airDate: '2026-11-01T12:00:00Z' },
      { id: 'e2', number: 2, title: 'Two', airDate: '2026-11-20T12:00:00Z' },
    ],
  },
] as never);

function trackerWith(partial: Partial<EpisodesTracker>): EpisodesTracker {
  return {
    now: NOW,
    canTrack: true,
    isResolving: false,
    rewatch: null,
    summary: { watched: 1 },
    ...partial,
  } as EpisodesTracker;
}

function remember(status: WatchStatus | undefined, partial: Partial<EpisodesTracker> = {}) {
  jest.mocked(useTitleStatus).mockReturnValue(status);
  renderHook(() => useRememberTracking(MEDIA, seasons, trackerWith(partial)));
}

describe('useRememberTracking', () => {
  afterEach(() => jest.clearAllMocks());

  it.each<[string, WatchStatus, Partial<EpisodesTracker>, string]>([
    ['being watched', 'watching', {}, 'watching-next'],
    ['watched', 'watched', {}, 'watched-next'],
    ['watched without episodes', 'watched', { summary: { watched: 0, aired: 1 } }, 'start-watched'],
    ['not started', 'none', { summary: { watched: 0, aired: 1 } }, 'start'],
    [
      'just started again',
      'watching',
      { rewatch: REWATCH, summary: { watched: 0, aired: 1 } },
      'rewatching-next',
    ],
  ])('remembers a show that is %s', (_case, status, tracker, state) => {
    remember(status, tracker);
    expect(rememberTrackingState).toHaveBeenCalledWith('simpsons', state);
  });

  it('waits for the progress, the client clock and the state of the show', () => {
    remember('watching', { isResolving: true });
    remember('watching', { now: Number.POSITIVE_INFINITY });
    remember(undefined);
    expect(rememberTrackingState).not.toHaveBeenCalled();
  });
});
