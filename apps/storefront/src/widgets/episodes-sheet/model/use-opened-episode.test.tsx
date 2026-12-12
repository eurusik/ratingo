import { act, renderHook } from '@testing-library/react';
import type { Episode } from '@/entities/episode';
import { useOpenedEpisode } from './use-opened-episode';

const E592: Episode = { id: 'e592', seasonNumber: 1, number: 592, title: 'Серія 592' };

describe('useOpenedEpisode', () => {
  it('remembers where to return after going back from an episode', () => {
    const { result } = renderHook(() => useOpenedEpisode());
    act(() => result.current.open(E592));
    act(() => result.current.close());

    expect(result.current.episode).toBeUndefined();
    expect(result.current.returnTo).toBe(E592);
  });

  it('forgets the episode once the list has landed on it', () => {
    const { result } = renderHook(() => useOpenedEpisode());
    act(() => result.current.open(E592));
    act(() => result.current.close());
    act(() => result.current.returned());

    expect(result.current.returnTo).toBeUndefined();
  });

  it('does not carry the episode over when the whole sheet closes', () => {
    const { result } = renderHook(() => useOpenedEpisode());
    act(() => result.current.open(E592));
    act(() => result.current.dismiss());

    expect(result.current.episode).toBeUndefined();
    expect(result.current.returnTo).toBeUndefined();
  });
});
