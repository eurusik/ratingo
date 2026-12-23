import { renderHook } from '@testing-library/react';
import { useOpeningFilter } from './use-opening-filter';

const NOTHING = { episodes: 0, waiting: 0, postponed: 0 };

describe('useOpeningFilter', () => {
  it('stays on new episodes after the last one is watched', () => {
    const { result, rerender } = renderHook(useOpeningFilter, {
      initialProps: { ...NOTHING, episodes: 1, waiting: 2 },
    });
    expect(result.current).toBe('episodes');

    rerender({ ...NOTHING, waiting: 3 });

    expect(result.current).toBe('episodes');
  });

  it('opens the postponed shows when the last show is paused, not watched', () => {
    const { result, rerender } = renderHook(useOpeningFilter, {
      initialProps: { ...NOTHING, episodes: 1 },
    });

    rerender({ ...NOTHING, postponed: 1 });

    expect(result.current).toBe('postponed');
  });

  it('opens the first list with shows and moves on when new episodes come', () => {
    const { result, rerender } = renderHook(useOpeningFilter, {
      initialProps: { ...NOTHING, waiting: 2 },
    });
    expect(result.current).toBe('waiting');

    rerender({ ...NOTHING, episodes: 1, waiting: 1 });

    expect(result.current).toBe('episodes');
  });
});
