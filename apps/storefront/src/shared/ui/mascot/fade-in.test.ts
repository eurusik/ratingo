import { fadeInFrameByFrame } from './fade-in';

let nextFrame: FrameRequestCallback | undefined;

function drawAt(now: number) {
  const draw = nextFrame;
  nextFrame = undefined;
  draw?.(now);
}

describe('fadeInFrameByFrame', () => {
  beforeEach(() => {
    jest.spyOn(window, 'requestAnimationFrame').mockImplementation((callback) => {
      nextFrame = callback;
      return 1;
    });
    jest.spyOn(window, 'cancelAnimationFrame').mockImplementation(() => {
      nextFrame = undefined;
    });
  });
  afterEach(() => jest.restoreAllMocks());

  it('writes a higher opacity on every frame, because Safari freezes a CSS fade during a slide', () => {
    const element = document.createElement('div');
    const onEnd = jest.fn();
    const drawn: number[] = [];

    fadeInFrameByFrame(element, onEnd);
    for (const now of [1000, 1060, 1120, 1180, 1240]) {
      drawAt(now);
      drawn.push(Number(element.style.opacity));
    }

    expect(drawn[0]).toBe(0);
    expect(drawn.at(-1)).toBe(1);
    expect(drawn).toEqual([...new Set(drawn)].sort((a, b) => a - b));
    expect(onEnd).toHaveBeenCalledTimes(1);
    expect(nextFrame).toBeUndefined();
  });

  it('leaves nothing behind when it is stopped halfway', () => {
    const element = document.createElement('div');
    const onEnd = jest.fn();
    const stop = fadeInFrameByFrame(element, onEnd);
    drawAt(1000);
    drawAt(1100);

    stop();

    expect(element.style.opacity).toBe('');
    expect(nextFrame).toBeUndefined();
    expect(onEnd).not.toHaveBeenCalled();
  });
});
