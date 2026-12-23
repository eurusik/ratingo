import { createMove } from './move';

describe('createMove', () => {
  it('slows quick glances down so the eyes never jerk', () => {
    const { tweens } = createMove<'look'>([[0, 'look', 30, 0.1, 'out']]);

    expect(tweens[0]).toMatchObject({ duration: 0.36, easing: 'soft' });
  });

  it('ends a slowed glance before the next one starts', () => {
    const { tweens } = createMove<'look'>([
      [0, 'look', 30, 0.1],
      [0.2, 'look', 0, 0.5],
    ]);

    expect(tweens[0].duration).toBeCloseTo(0.2);
  });

  it('keeps instant jumps behind a closed eyelid instant', () => {
    const { tweens } = createMove<'look'>([[0, 'look', 30, 0.01]]);

    expect(tweens[0].duration).toBe(0.01);
  });
});
