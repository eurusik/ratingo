import { libraryApi, type WatchState } from '@/shared/api';
import { getDictionary } from '@/shared/i18n';
import { moveSpecs } from './library-move-specs';
import type { PlanRow } from './plan-order';

jest.mock('@/shared/api', () => ({
  libraryApi: {
    save: jest.fn(),
    unsave: jest.fn(),
    setState: jest.fn(),
    startWatching: jest.fn(),
  },
}));
jest.mock('@/features/shelve-show', () => ({}));

function planned(type: 'movie' | 'show', state: WatchState | null): PlanRow {
  return {
    title: { mediaItemId: 'title-id', type, slug: 'title', title: 'Назва' },
    addedAt: 0,
    lists: ['for_later'],
    state,
    rating: null,
  };
}

describe('undoing a move out of the plan', () => {
  const specs = moveSpecs(getDictionary('uk'));

  beforeEach(() => jest.clearAllMocks());

  it.each<[WatchState | null, WatchState]>([
    ['completed', 'completed'],
    ['planned', 'planned'],
    [null, 'planned'],
  ])('puts a movie that was %s back as %s', async (before, after) => {
    await specs.markMovieWatched(planned('movie', before), null).revert();

    expect(libraryApi.save).toHaveBeenCalledWith('title-id', 'for_later');
    expect(libraryApi.setState).toHaveBeenCalledWith('title-id', after, 'movie');
  });

  it.each<[WatchState | null, WatchState]>([
    ['paused', 'paused'],
    ['dropped', 'dropped'],
    [null, 'planned'],
  ])('puts a show that was %s back as %s', async (before, after) => {
    await specs.start(planned('show', before)).revert();

    expect(libraryApi.save).toHaveBeenCalledWith('title-id', 'for_later');
    expect(libraryApi.setState).toHaveBeenCalledWith('title-id', after, 'show');
  });
});
