import { glideToCenter } from './glide-to-center';

const VIEW_HEIGHT = 600;
const ROW_HEIGHT = 100;
const FRAME_MS = 16;

function box(top: number, height: number): DOMRect {
  return { top, height, bottom: top + height } as DOMRect;
}

function rowAt(place: number, scroller: HTMLElement, contentHeight = 10_000) {
  const row = document.createElement('div');
  scroller.append(row);
  let scrolled = 0;
  const steps: number[] = [];
  Object.defineProperties(scroller, {
    scrollTop: { get: () => scrolled },
    scrollHeight: { value: contentHeight },
    clientHeight: { value: VIEW_HEIGHT },
  });
  scroller.getBoundingClientRect = () => box(0, VIEW_HEIGHT);
  row.getBoundingClientRect = () => box(place - scrolled, ROW_HEIGHT);
  scroller.scrollBy = ((options: ScrollToOptions) => {
    scrolled += options.top ?? 0;
    steps.push(options.top ?? 0);
  }) as typeof scroller.scrollBy;
  return { row, steps, scrolled: () => scrolled };
}

describe('glideToCenter', () => {
  let scroller: HTMLElement;
  let now = 0;
  let pending: FrameRequestCallback | null = null;

  const runFrames = (count: number) => {
    for (let index = 0; index < count && pending; index += 1) {
      const callback = pending;
      pending = null;
      now += FRAME_MS;
      callback(now);
    }
  };

  beforeEach(() => {
    now = 0;
    pending = null;
    jest.spyOn(window, 'requestAnimationFrame').mockImplementation((callback) => {
      pending = callback;
      return 1;
    });
    jest.spyOn(window, 'cancelAnimationFrame').mockImplementation(() => {
      pending = null;
    });
    scroller = document.createElement('div');
    scroller.style.overflowY = 'auto';
    document.body.append(scroller);
  });

  afterEach(() => {
    jest.restoreAllMocks();
    document.body.replaceChildren();
  });

  it('moves in many small steps and ends with the row in the centre', () => {
    const { row, steps, scrolled } = rowAt(2250, scroller);

    glideToCenter(row);
    runFrames(200);

    expect(scrolled()).toBeCloseTo(2000);
    expect(steps.length).toBeGreaterThan(30);
    expect(Math.max(...steps)).toBeLessThan(200);
  });

  it('slows down before the end of the list when the row cannot reach the centre', () => {
    const { row, steps, scrolled } = rowAt(2250, scroller, VIEW_HEIGHT + 1800);

    glideToCenter(row);
    runFrames(200);

    expect(scrolled()).toBeCloseTo(1800);
    expect(steps.at(-1)).toBeLessThan(5);
  });

  it('stops where it is when the viewer scrolls', () => {
    const { row, scrolled } = rowAt(2250, scroller);

    glideToCenter(row);
    runFrames(20);
    const reached = scrolled();
    window.dispatchEvent(new Event('wheel'));
    runFrames(200);

    expect(reached).toBeGreaterThan(0);
    expect(scrolled()).toBe(reached);
  });

  it('waits for the list of an opening dialog and never moves what is around it', () => {
    const outside = jest.fn();
    scroller.scrollBy = outside;
    const dialog = document.createElement('div');
    dialog.setAttribute('role', 'dialog');
    const list = document.createElement('div');
    dialog.append(list);
    scroller.append(dialog);
    const { row, scrolled } = rowAt(1250, list);

    glideToCenter(row);
    runFrames(10);
    expect(scrolled()).toBe(0);

    list.style.overflowY = 'auto';
    runFrames(200);
    expect(scrolled()).toBeCloseTo(1000);
    expect(outside).not.toHaveBeenCalled();
  });
});
