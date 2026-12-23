import type { Actor } from './mascot-actor';
import { runWhileVisible } from './visible-clock';

type FrameCallback = (now: number) => void;

function createActor(isMoving: boolean) {
  const tick = jest.fn<void, [number]>();
  return { enter: jest.fn(), touch: jest.fn(), tick, isMoving } satisfies Actor;
}

describe('runWhileVisible', () => {
  let frames: Map<number, FrameCallback>;
  let reportVisibility: (isIntersecting: boolean) => void;
  const originalObserver = globalThis.IntersectionObserver;

  const showFrame = (now: number) => {
    const due = [...frames.values()];
    frames.clear();
    due.forEach((callback) => callback(now));
  };

  beforeEach(() => {
    frames = new Map();
    let lastId = 0;
    jest.spyOn(performance, 'now').mockReturnValue(1000);
    jest.spyOn(window, 'requestAnimationFrame').mockImplementation((callback) => {
      lastId += 1;
      frames.set(lastId, callback);
      return lastId;
    });
    jest.spyOn(window, 'cancelAnimationFrame').mockImplementation((id) => void frames.delete(id));
    globalThis.IntersectionObserver = class {
      constructor(callback: IntersectionObserverCallback) {
        reportVisibility = (isIntersecting) =>
          callback([{ isIntersecting } as IntersectionObserverEntry], this as never);
      }
      observe() {}
      disconnect() {}
    } as never;
  });

  afterEach(() => {
    jest.restoreAllMocks();
    globalThis.IntersectionObserver = originalObserver;
  });

  it('runs on screen and stops completely off screen', () => {
    const actor = createActor(true);
    runWhileVisible(document.createElement('div'), actor);
    expect(frames.size).toBe(0);

    reportVisibility(true);
    showFrame(1016);
    expect(actor.tick).toHaveBeenCalledTimes(1);

    reportVisibility(false);
    expect(frames.size).toBe(0);
  });

  it('draws fewer frames while the mascot only breathes', () => {
    const actor = createActor(false);
    runWhileVisible(document.createElement('div'), actor);
    reportVisibility(true);

    [1011, 1022, 1033, 1044].forEach(showFrame);

    expect(actor.tick).toHaveBeenCalledTimes(1);
  });

  it('never moves time backwards', () => {
    const actor = createActor(true);
    runWhileVisible(document.createElement('div'), actor);
    reportVisibility(true);

    showFrame(995);

    expect(actor.tick).toHaveBeenCalledWith(0);
  });

  it('stops after a broken frame instead of failing on every next one', () => {
    const actor = createActor(true);
    actor.tick.mockImplementation(() => {
      throw new Error('broken art');
    });
    runWhileVisible(document.createElement('div'), actor);
    reportVisibility(true);

    expect(() => showFrame(1016)).toThrow('broken art');
    expect(frames.size).toBe(0);
  });
});
