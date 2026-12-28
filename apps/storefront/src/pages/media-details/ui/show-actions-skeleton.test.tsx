import { render } from '@testing-library/react';
import type { TrackingState } from '@/entities/episode';
import { ShowActionsSkeleton } from './show-actions-skeleton';

function skeletonCount(state: TrackingState, hasMark = false): number {
  const { container } = render(<ShowActionsSkeleton state={state} hasMark={hasMark} />);
  return container.querySelectorAll('.skeleton').length;
}

describe('ShowActionsSkeleton', () => {
  it('draws a different shape for each tracking state', () => {
    const counts = (['guest', 'start', 'watching', 'watching-next'] as const).map((state) =>
      skeletonCount(state),
    );
    expect(new Set(counts).size).toBe(4);
  });

  it('adds the next-episode line only when an episode is coming', () => {
    expect(skeletonCount('watching-next')).toBe(skeletonCount('watching') + 1);
  });

  it('keeps room for «Дивитись спочатку» of a watched show', () => {
    expect(skeletonCount('watched')).toBe(skeletonCount('watching') + 1);
    expect(skeletonCount('start-watched')).toBe(skeletonCount('start') + 1);
  });

  it('keeps room for the number of the viewing while the show is watched again', () => {
    expect(skeletonCount('rewatching')).toBe(skeletonCount('watching') + 1);
  });

  it('keeps room for the watch-again mark of a tracked show', () => {
    expect(skeletonCount('watching', true)).toBe(skeletonCount('watching') + 1);
  });
});
