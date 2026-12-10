import { renderHook } from '@testing-library/react';
import type { LibraryCounts } from '@/shared/api';
import { useStartsEmpty } from './starts-empty';

const EMPTY: LibraryCounts = {
  watching: 0,
  paused: 0,
  dropped: 0,
  completed: 0,
  caughtUp: 0,
  forLater: 0,
  considering: 0,
};

describe('useStartsEmpty', () => {
  it('waits while the followed people are unknown, as after a failed read', () => {
    const { result, rerender } = renderHook(
      ({ peopleCount }: { peopleCount: number | undefined }) => useStartsEmpty(EMPTY, peopleCount),
      { initialProps: { peopleCount: undefined as number | undefined } },
    );

    expect(result.current).toBeUndefined();

    rerender({ peopleCount: 3 });
    expect(result.current).toBe(false);
  });

  it('starts a viewer with no titles and no people on the new-user screen', () => {
    const { result } = renderHook(() => useStartsEmpty(EMPTY, 0));

    expect(result.current).toBe(true);
  });

  it('keeps a viewer who only follows people on their lists', () => {
    const { result } = renderHook(() => useStartsEmpty(EMPTY, 2));

    expect(result.current).toBe(false);
  });

  it('decides once and keeps the answer when the counts change later', () => {
    const { result, rerender } = renderHook(
      ({ peopleCount }: { peopleCount: number }) => useStartsEmpty(EMPTY, peopleCount),
      { initialProps: { peopleCount: 0 } },
    );

    rerender({ peopleCount: 1 });
    expect(result.current).toBe(true);
  });
});
