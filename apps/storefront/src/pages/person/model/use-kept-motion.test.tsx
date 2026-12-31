import { Activity, useRef } from 'react';
import { render } from '@testing-library/react';
import { useKeptMotion } from './use-kept-motion';

function Glow() {
  const ref = useRef<HTMLSpanElement>(null);
  useKeptMotion(ref);
  return <span ref={ref} />;
}

const page = (mode: 'visible' | 'hidden') => (
  <Activity mode={mode}>
    <Glow />
  </Activity>
);

describe('useKeptMotion', () => {
  afterEach(() => Reflect.deleteProperty(HTMLElement.prototype, 'getAnimations'));

  it('goes on from the same moment when the page is shown again', () => {
    let animation = { currentTime: 0 };
    Object.defineProperty(HTMLElement.prototype, 'getAnimations', {
      value: () => [animation],
      configurable: true,
    });
    const { rerender, unmount } = render(page('visible'));
    animation.currentTime = 3800;
    rerender(page('hidden'));
    animation = { currentTime: 0 };

    rerender(page('visible'));

    expect(animation.currentTime).toBe(3800);
    unmount();
  });
});
