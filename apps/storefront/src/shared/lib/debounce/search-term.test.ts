import { act, renderHook } from '@testing-library/react';
import { SEARCH_DEBOUNCE_MS, useSearchTerm } from './search-term';

describe('useSearchTerm', () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  it('settles on the trimmed text once typing pauses', () => {
    const { result, rerender } = renderHook(({ query }) => useSearchTerm(query), {
      initialProps: { query: '' },
    });

    rerender({ query: '  інтер ' });
    expect(result.current).toBeUndefined();

    act(() => jest.advanceTimersByTime(SEARCH_DEBOUNCE_MS));
    expect(result.current).toBe('інтер');
  });

  it('treats blank text as no search', () => {
    const { result } = renderHook(() => useSearchTerm('   '));

    act(() => jest.advanceTimersByTime(SEARCH_DEBOUNCE_MS));
    expect(result.current).toBeUndefined();
  });
});
