import { renderHook } from '@testing-library/react';
import { useLibraryCounts } from '@/entities/library';
import { useFollowedPeopleCount } from '@/entities/person';
import { useMainListCount } from './list-counts';

jest.mock('@/entities/library', () => ({
  ...jest.requireActual<object>('@/entities/library'),
  useLibraryCounts: jest.fn(),
}));
jest.mock('@/entities/person', () => ({ useFollowedPeopleCount: jest.fn() }));

const COUNTS = {
  watching: 3,
  paused: 1,
  dropped: 2,
  completed: 9,
  caughtUp: 4,
  forLater: 5,
  considering: 6,
};

describe('useMainListCount', () => {
  it('counts people from the follows and titles from the library', () => {
    jest.mocked(useLibraryCounts).mockReturnValue(COUNTS);
    jest.mocked(useFollowedPeopleCount).mockReturnValue(5);

    const { result } = renderHook(() => useMainListCount());

    expect(result.current('people')).toBe(5);
    expect(result.current('watching')).toBe(7);
    expect(result.current('plan')).toBe(11);
    expect(result.current('history')).toBe(9);
  });

  it('leaves each count out until its own source loads', () => {
    jest.mocked(useLibraryCounts).mockReturnValue(undefined);
    jest.mocked(useFollowedPeopleCount).mockReturnValue(2);

    const { result } = renderHook(() => useMainListCount());

    expect(result.current('people')).toBe(2);
    expect(result.current('watching')).toBeUndefined();
  });
});
