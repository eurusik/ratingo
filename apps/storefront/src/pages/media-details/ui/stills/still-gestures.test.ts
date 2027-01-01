import { attachStillGestures } from './still-gestures';

const STAGE = { width: 400, height: 800 };
const PICTURE = { width: 400, height: 225 };
const QUICK_MS = 20;
const SLOW_MS = 400;

type Finger = [x: number, y: number];

function sized<T extends HTMLElement>(element: T, { width, height }: typeof STAGE): T {
  Object.defineProperties(element, {
    offsetWidth: { value: width },
    offsetHeight: { value: height },
  });
  element.getBoundingClientRect = () => ({ left: 0, top: 0, width, height }) as DOMRect;
  return element;
}

function mount() {
  const scroller = sized(document.createElement('ul'), STAGE);
  const picture = sized(document.createElement('span'), PICTURE);
  const retry = document.createElement('button');
  const curtain = document.createElement('div');
  picture.append(retry);
  scroller.append(picture);
  document.body.append(curtain, scroller);
  const on = {
    onTap: jest.fn(),
    onPullStart: jest.fn(),
    onPullEnd: jest.fn(),
    onZoomChange: jest.fn(),
    onClose: jest.fn(),
  };
  const gestures = attachStillGestures({ scroller, curtain, findPicture: () => picture, ...on });
  let clock = 0;
  const touch = (
    type: string,
    fingers: Finger[],
    elapsed = QUICK_MS,
    target: Element = picture,
  ) => {
    const event = new Event(type, { bubbles: true, cancelable: true });
    clock += elapsed;
    Object.defineProperty(event, 'timeStamp', { value: clock });
    Object.assign(event, { touches: fingers.map(([clientX, clientY]) => ({ clientX, clientY })) });
    target.dispatchEvent(event);
    return event;
  };
  const drag = (path: Finger[], elapsed = QUICK_MS) => {
    touch('touchstart', [path[0]!]);
    const moves = path.slice(1).map((finger) => touch('touchmove', [finger], elapsed));
    touch('touchend', [], elapsed);
    return moves;
  };
  const tap = (at: Finger, pause = SLOW_MS) => {
    touch('touchstart', [at], pause);
    return touch('touchend', []);
  };
  return { scroller, picture, retry, curtain, gestures, touch, drag, tap, ...on };
}

describe('still gestures', () => {
  beforeEach(() => {
    jest.useFakeTimers();
    jest.spyOn(window, 'matchMedia').mockReturnValue({ matches: true } as MediaQueryList);
  });

  afterEach(() => {
    jest.useRealTimers();
    jest.restoreAllMocks();
    document.body.innerHTML = '';
  });

  it('reports a single tap once it can no longer become a double one', () => {
    const { tap, onTap } = mount();
    tap([200, 400]);
    expect(onTap).not.toHaveBeenCalled();
    jest.runAllTimers();
    expect(onTap).toHaveBeenCalledTimes(1);
  });

  it('zooms with a double tap, locks the list, and zooms back out', () => {
    const { tap, picture, scroller, onTap, onZoomChange } = mount();
    tap([200, 400]);
    tap([200, 400], QUICK_MS);
    jest.runAllTimers();

    expect(onTap).not.toHaveBeenCalled();
    expect(picture.style.transform).toContain('scale(2.5)');
    expect(scroller).toHaveAttribute('data-zoomed');

    tap([200, 400]);
    tap([200, 400], QUICK_MS);
    expect(picture.style.transform).toBe('');
    expect(scroller).not.toHaveAttribute('data-zoomed');
    expect(onZoomChange.mock.calls).toEqual([[true], [false]]);
  });

  it('does not count a touch that stops a moving list as a tap', () => {
    const { tap, scroller, onTap } = mount();
    scroller.scrollLeft = 150;
    tap([200, 400]);
    jest.runAllTimers();
    expect(onTap).not.toHaveBeenCalled();
  });

  it('leaves sideways moves to the browser', () => {
    const { drag, picture, onPullStart } = mount();
    const moves = drag([
      [300, 400],
      [280, 402],
      [120, 410],
    ]);
    expect(moves.some((move) => move.defaultPrevented)).toBe(false);
    expect(onPullStart).not.toHaveBeenCalled();
    expect(picture.style.transform).toBe('');
  });

  it('closes when the still is pulled far down', () => {
    const { drag, curtain, onClose, onPullEnd } = mount();
    drag(
      [
        [200, 300],
        [200, 320],
        [200, 420],
        [200, 470],
      ],
      SLOW_MS,
    );
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(onPullEnd).not.toHaveBeenCalled();
    expect(Number(curtain.style.opacity)).toBeLessThan(1);
  });

  it('closes after a short but quick pull', () => {
    const { drag, onClose } = mount();
    drag([
      [200, 300],
      [200, 320],
      [200, 360],
    ]);
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('puts the still back after a short slow pull', () => {
    const { drag, picture, curtain, onClose, onPullEnd } = mount();
    drag(
      [
        [200, 300],
        [200, 320],
        [200, 380],
      ],
      SLOW_MS,
    );
    expect(onClose).not.toHaveBeenCalled();
    expect(onPullEnd).toHaveBeenCalledTimes(1);
    expect(picture.style.transform).toBe('');
    expect(curtain.style.opacity).toBe('');
  });

  describe('when a finger lands on a still that is springing back', () => {
    const pullAndLetGo = () => {
      jest.spyOn(window, 'matchMedia').mockReturnValue({ matches: false } as MediaQueryList);
      const mounted = mount();
      mounted.drag(
        [
          [200, 300],
          [200, 320],
          [200, 400],
        ],
        SLOW_MS,
      );
      jest.advanceTimersByTime(50);
      expect(mounted.picture.style.transform).not.toBe('');
      return mounted;
    };

    it.each<[string, Finger[]]>([
      ['a tap', [[200, 400]]],
      [
        'a sideways move',
        [
          [300, 400],
          [280, 400],
          [270, 400],
        ],
      ],
    ])('finishes the way back after %s', (_, path) => {
      const { drag, picture, curtain } = pullAndLetGo();
      drag(path);
      jest.runAllTimers();
      expect(picture.style.transform).toBe('');
      expect(curtain.style.opacity).toBe('');
    });
  });

  it('puts a pinched still back after a third finger', () => {
    const { touch, picture } = mount();
    const two: Finger[] = [
      [150, 400],
      [250, 400],
    ];
    touch('touchstart', two);
    touch('touchmove', [
      [180, 400],
      [220, 400],
    ]);
    touch('touchstart', [...two, [300, 500]]);
    touch('touchend', []);
    expect(picture.style.transform).toBe('');
  });

  it('zooms with two fingers and never below the resting size', () => {
    const { touch, picture } = mount();
    const pinch = (from: [Finger, Finger], to: [Finger, Finger]) => {
      touch('touchstart', from);
      touch('touchmove', to);
      touch('touchend', []);
    };
    pinch(
      [
        [150, 400],
        [250, 400],
      ],
      [
        [100, 400],
        [300, 400],
      ],
    );
    expect(picture.style.transform).toContain('scale(2)');
    pinch(
      [
        [50, 400],
        [350, 400],
      ],
      [
        [180, 400],
        [220, 400],
      ],
    );
    expect(picture.style.transform).toBe('');
  });

  it('turns a pull into a pinch when a second finger lands', () => {
    const { touch, curtain, onClose, onPullEnd } = mount();
    touch('touchstart', [[200, 300]]);
    touch('touchmove', [[200, 320]]);
    touch('touchmove', [[200, 500]]);
    touch('touchstart', [
      [200, 500],
      [300, 500],
    ]);
    touch('touchend', []);
    expect(onPullEnd).toHaveBeenCalledTimes(1);
    expect(onClose).not.toHaveBeenCalled();
    expect(curtain.style.opacity).toBe('');
  });

  it('leaves a button inside the still to work as a button', () => {
    const { touch, retry, onTap } = mount();
    touch('touchstart', [[200, 400]], QUICK_MS, retry);
    const release = touch('touchend', [], QUICK_MS, retry);
    jest.runAllTimers();
    expect(release.defaultPrevented).toBe(false);
    expect(onTap).not.toHaveBeenCalled();
  });

  it('closes when the mouse clicks beside the still, but not on it', () => {
    const { scroller, picture, onClose } = mount();
    const click = (target: Element) => {
      const event = new MouseEvent('click', { bubbles: true });
      Object.assign(event, { pointerType: 'mouse' });
      target.dispatchEvent(event);
    };
    click(picture);
    expect(onClose).not.toHaveBeenCalled();
    click(scroller);
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('stops listening once detached', () => {
    const { tap, gestures, onTap } = mount();
    gestures.detach();
    tap([200, 400]);
    jest.runAllTimers();
    expect(onTap).not.toHaveBeenCalled();
  });
});
