import fc from 'fast-check';
import {
  HIDDEN_AT_TOP,
  nextBackToTopState,
  type BackToTopState,
  type ScrollSample,
} from './back-to-top-visibility';

const SCREEN = 800;

function at(y: number, overrides: Partial<ScrollSample> = {}): ScrollSample {
  return { y, viewportHeight: SCREEN, isListEndInView: false, isToastShown: false, ...overrides };
}

function scroll(positions: number[], from: BackToTopState = HIDDEN_AT_TOP): BackToTopState {
  return positions.reduce((state, y) => nextBackToTopState(state, at(y)), from);
}

describe('nextBackToTopState', () => {
  it('stays hidden while scrolling down a long list', () => {
    expect(scroll([500, 1500, 3000, 6000]).isVisible).toBe(false);
  });

  it('appears once the reader pulls back up far enough', () => {
    expect(scroll([3000, 6000, 5950]).isVisible).toBe(false);
    expect(scroll([3000, 6000, 5870]).isVisible).toBe(true);
  });

  it('hides again as soon as the reader heads down', () => {
    const shown = scroll([6000, 5800]);
    expect(nextBackToTopState(shown, at(5820)).isVisible).toBe(true);
    expect(nextBackToTopState(shown, at(5850)).isVisible).toBe(false);
  });

  it('stays hidden when the reader heads down again after a jump up', () => {
    expect(scroll([6000, 2500, 3000, 4000]).isVisible).toBe(false);
  });

  it('never appears while scrolling down, wherever the reader started', () => {
    fc.assert(
      fc.property(
        fc.array(fc.integer({ min: 0, max: 20_000 }), { maxLength: 20 }),
        fc.array(fc.integer({ min: 1, max: 2_000 }), { minLength: 1, maxLength: 20 }),
        (history, steps) => {
          const hidden = { ...scroll(history), isVisible: false };
          let y = hidden.lastY;
          const descent = steps.map((step) => (y += step));
          return !scroll(descent, hidden).isVisible;
        },
      ),
    );
  });

  it('keeps the progress up when an update arrives without scrolling', () => {
    const halfway = scroll([6000, 5920]);
    const afterToastCloses = nextBackToTopState(halfway, at(5920));
    expect(nextBackToTopState(afterToastCloses, at(5870)).isVisible).toBe(true);
  });

  it('never shows within the first two screens', () => {
    expect(scroll([6000, 1500]).isVisible).toBe(false);
  });

  it('gives way to the end of the list and to toasts', () => {
    const shown = scroll([6000, 5800]);
    expect(nextBackToTopState(shown, at(5700, { isListEndInView: true })).isVisible).toBe(false);
    expect(nextBackToTopState(shown, at(5700, { isToastShown: true })).isVisible).toBe(false);
  });

  it('never shows while the end of the list or a toast is on screen', () => {
    fc.assert(
      fc.property(
        fc.array(fc.integer({ min: 0, max: 20_000 }), { minLength: 1, maxLength: 30 }),
        fc.boolean(),
        (positions, isToast) => {
          const state = positions.reduce(
            (current, y) =>
              nextBackToTopState(
                current,
                at(y, { isListEndInView: !isToast, isToastShown: isToast }),
              ),
            HIDDEN_AT_TOP,
          );
          return !state.isVisible;
        },
      ),
    );
  });
});
