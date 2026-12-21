import { PINCH_ZOOM_GUARD_SCRIPT } from './pinch-zoom-guard-script';

function runWithPointer(pointer: 'coarse' | 'fine') {
  window.matchMedia = (query: string) =>
    ({ matches: query === `(pointer: ${pointer})` }) as MediaQueryList;
  new Function(PINCH_ZOOM_GUARD_SCRIPT)();
}

function gestureListeners(addEventListener: jest.SpyInstance) {
  return addEventListener.mock.calls.filter(([type]) => type === 'gesturestart');
}

describe('PINCH_ZOOM_GUARD_SCRIPT', () => {
  const browserMatchMedia = window.matchMedia;

  afterEach(() => {
    jest.restoreAllMocks();
    window.matchMedia = browserMatchMedia;
  });

  it('cancels the pinch gesture on touch screens', () => {
    const addEventListener = jest.spyOn(document, 'addEventListener');
    runWithPointer('coarse');

    const [[, listener]] = gestureListeners(addEventListener);
    const gesture = new Event('gesturestart', { cancelable: true });
    (listener as EventListener)(gesture);

    expect(gesture.defaultPrevented).toBe(true);
  });

  it('leaves trackpad pinch zoom alone on desktop', () => {
    const addEventListener = jest.spyOn(document, 'addEventListener');
    runWithPointer('fine');

    expect(gestureListeners(addEventListener)).toHaveLength(0);
  });
});
