import { renderHook } from '@testing-library/react';
import type { FollowedPeopleTally } from '@/entities/person';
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

const WITH_TITLES: LibraryCounts = { ...EMPTY, watching: 2 };

const loading: FollowedPeopleTally = { count: undefined, hasFailed: false };
const failed: FollowedPeopleTally = { count: undefined, hasFailed: true };
const following = (count: number): FollowedPeopleTally => ({ count, hasFailed: false });

function renderStartsEmpty(counts: LibraryCounts | undefined, people: FollowedPeopleTally) {
  return renderHook(({ counts: current, people: tally }) => useStartsEmpty(current, tally), {
    initialProps: { counts, people },
  });
}

describe('useStartsEmpty', () => {
  it('waits while the followed people load', () => {
    expect(renderStartsEmpty(EMPTY, loading).result.current).toBeUndefined();
  });

  it('starts a viewer with no titles and no people on the new-user screen', () => {
    expect(renderStartsEmpty(EMPTY, following(0)).result.current).toBe(true);
  });

  it('keeps a viewer who only follows people on their lists', () => {
    expect(renderStartsEmpty(EMPTY, following(2)).result.current).toBe(false);
  });

  it('decides from the library alone when the followed people fail to load', () => {
    expect(renderStartsEmpty(EMPTY, failed).result.current).toBe(true);
    expect(renderStartsEmpty(WITH_TITLES, failed).result.current).toBe(false);
  });

  it('takes the people into account once a later read succeeds', () => {
    const { result, rerender } = renderStartsEmpty(EMPTY, failed);
    expect(result.current).toBe(true);

    rerender({ counts: EMPTY, people: following(3) });
    expect(result.current).toBe(false);
  });

  it('decides once and keeps the answer when the counts change later', () => {
    const { result, rerender } = renderStartsEmpty(EMPTY, following(0));

    rerender({ counts: WITH_TITLES, people: following(1) });
    expect(result.current).toBe(true);
  });
});
