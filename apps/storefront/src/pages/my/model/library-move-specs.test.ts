import { libraryApi, type WatchState } from '@/shared/api';
import { getDictionary } from '@/shared/i18n';
import type { HistoryRow } from './history-months';
import { moveSpecs } from './library-move-specs';
import type { PlanRow } from './plan-order';

jest.mock('@/shared/api', () => ({
  libraryApi: {
    save: jest.fn(),
    unsave: jest.fn(),
    setState: jest.fn(),
    startWatching: jest.fn(),
    addViewing: jest.fn(),
    removeViewing: jest.fn(),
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

describe('watching a planned movie again', () => {
  const again = () =>
    moveSpecs(getDictionary('uk')).watchMovieAgain(planned('movie', 'completed'), 'new-id', null);

  beforeEach(() => jest.clearAllMocks());

  it('adds a viewing instead of marking the movie once more', async () => {
    const spec = again();
    await spec.commit();

    expect(spec.message).toBe('Переглянуто ще раз: Назва');
    expect(libraryApi.addViewing).toHaveBeenCalledWith('title-id', 'new-id');
    expect(libraryApi.setState).not.toHaveBeenCalled();
  });

  it('undoes only that viewing and puts the movie back on its lists', async () => {
    await again().revert();

    expect(libraryApi.removeViewing).toHaveBeenCalledWith('title-id', 'new-id');
    expect(libraryApi.save).toHaveBeenCalledWith('title-id', 'for_later');
    expect(libraryApi.setState).not.toHaveBeenCalled();
  });
});

describe('deleting one viewing from the history', () => {
  const row = {
    viewingId: 'second-viewing',
    viewingNumber: 2,
    watchedAt: '2026-11-17T18:00:00.000Z',
    isDateKnown: false,
    title: { mediaItemId: 'title-id', type: 'movie', slug: 'title', title: 'Назва' },
    rating: 80,
  } as HistoryRow;
  const removal = () => moveSpecs(getDictionary('uk')).removeViewing(row);

  beforeEach(() => jest.clearAllMocks());

  it('deletes that viewing and leaves the title where it is', async () => {
    const spec = removal();
    await spec.commit();

    expect(spec.from).toBe(spec.to);
    expect(libraryApi.removeViewing).toHaveBeenCalledWith('title-id', 'second-viewing');
    expect(libraryApi.setState).not.toHaveBeenCalled();
  });

  it('undoes it with the same date and the same doubt about it', async () => {
    await removal().revert();

    expect(libraryApi.addViewing).toHaveBeenCalledWith('title-id', 'second-viewing', {
      watchedAt: '2026-11-17T18:00:00.000Z',
      dateKnown: false,
    });
  });
});
