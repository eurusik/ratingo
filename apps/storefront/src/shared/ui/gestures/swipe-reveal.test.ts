import { attachSwipeReveal } from './swipe-reveal';

const REVEAL_WIDTH = 80;

const STEP_MS = 100;
let clock = 0;

const RELEASE_EVENTS = new Set(['pointerup', 'pointercancel', 'lostpointercapture']);

interface PointerOptions {
  clientY?: number;
  pointerType?: string;
  buttons?: number;
}

function pointer(target: Element, type: string, clientX: number, options: PointerOptions = {}) {
  const {
    clientY = 0,
    pointerType = 'touch',
    buttons = RELEASE_EVENTS.has(type) ? 0 : 1,
  } = options;
  const event = new MouseEvent(type, {
    bubbles: true,
    cancelable: true,
    clientX,
    clientY,
    buttons,
  });
  clock += STEP_MS;
  Object.assign(event, { pointerId: 1, isPrimary: true, pointerType });
  Object.defineProperty(event, 'timeStamp', { value: clock });
  target.dispatchEvent(event);
}

function tap(target: Element) {
  pointer(target, 'pointerdown', 0);
  pointer(target, 'pointerup', 0);
  target.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));
}

interface SwipeOptions {
  toY?: number;
  pointerType?: string;
}

function swipe(
  target: Element,
  fromX: number,
  toX: number,
  { toY = 0, pointerType }: SwipeOptions = {},
) {
  pointer(target, 'pointerdown', fromX, { pointerType });
  pointer(target, 'pointermove', (fromX + toX) / 2, { clientY: toY / 2, pointerType });
  pointer(target, 'pointermove', toX, { clientY: toY, pointerType });
  pointer(target, 'pointerup', toX, { clientY: toY, pointerType });
}

function mountRow(revealWidth = REVEAL_WIDTH) {
  const row = document.createElement('div');
  const actions = document.createElement('div');
  const action = document.createElement('button');
  const content = document.createElement('div');
  actions.append(action);
  row.append(actions, content);
  document.body.append(row);
  Object.defineProperty(actions, 'offsetWidth', { value: revealWidth });
  const onOpenedBySwipe = jest.fn();
  const reveal = attachSwipeReveal({ row, content, actions, onOpenedBySwipe });
  return { row, content, action, onOpenedBySwipe, ...reveal };
}

describe('attachSwipeReveal', () => {
  beforeEach(() => {
    jest.spyOn(window, 'matchMedia').mockReturnValue({ matches: true } as MediaQueryList);
  });

  afterEach(() => {
    jest.restoreAllMocks();
    document.body.innerHTML = '';
  });

  it('reveals the actions after a horizontal swipe past half their width', () => {
    const { row, content, detach } = mountRow();

    swipe(content, 200, 140);

    expect(content.style.transform).toBe(`translate3d(${-REVEAL_WIDTH}px, 0, 0)`);
    expect(row).toHaveAttribute('data-open');
    detach();
  });

  it('closes once one of its actions is pressed', () => {
    const { row, content, action, detach } = mountRow();
    swipe(content, 200, 140);

    tap(action);

    expect(row).not.toHaveAttribute('data-open');
    detach();
  });

  it('keeps following the finger when it takes the touch over from a link inside the row', () => {
    const { row, content, detach } = mountRow();
    const link = document.createElement('a');
    content.append(link);

    pointer(link, 'pointerdown', 200);
    pointer(link, 'pointermove', 180);
    pointer(link, 'lostpointercapture', 180);
    pointer(content, 'pointermove', 140);
    pointer(content, 'pointerup', 140);

    expect(row).toHaveAttribute('data-open');
    detach();
  });

  it('springs back after a short swipe', () => {
    const { row, content, detach } = mountRow();

    swipe(content, 200, 180);

    expect(content.style.transform).toBe('');
    expect(row).not.toHaveAttribute('data-open');
    detach();
  });

  it('leaves vertical drags to the page scroll', () => {
    const { content, detach } = mountRow();

    swipe(content, 200, 190, { toY: 80 });

    expect(content.style.transform).toBe('');
    detach();
  });

  it('closes on a tap of the open row without activating it', () => {
    const { row, content, detach } = mountRow();
    const onClick = jest.fn();
    row.addEventListener('click', onClick);
    swipe(content, 200, 100);

    content.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));
    expect(row).toHaveAttribute('data-open');

    tap(content);

    expect(onClick).not.toHaveBeenCalled();
    expect(row).not.toHaveAttribute('data-open');
    detach();
  });

  it('keeps only one row open', () => {
    const first = mountRow();
    const second = mountRow();

    swipe(first.content, 200, 100);
    swipe(second.content, 200, 100);

    expect(first.row).not.toHaveAttribute('data-open');
    expect(second.row).toHaveAttribute('data-open');
    first.detach();
    second.detach();
  });

  it('reveals the actions when keyboard focus reaches them', () => {
    const { row, action, detach } = mountRow();

    action.focus();

    expect(row).toHaveAttribute('data-open');
    detach();
  });

  it('stays put when its actions are hidden', () => {
    const { row, content, detach } = mountRow(0);

    swipe(content, 200, 100);

    expect(content.style.transform).toBe('');
    expect(row).not.toHaveAttribute('data-open');
    detach();
  });

  it('leaves mouse drags alone', () => {
    const { row, content, detach } = mountRow();

    swipe(content, 200, 100, { pointerType: 'mouse' });

    expect(content.style.transform).toBe('');
    expect(row).not.toHaveAttribute('data-open');
    detach();
  });

  it.each([
    ['the mouse once a menu opened from the row has closed', 'mouse'],
    ['a pen press whose release landed outside the row', 'pen'],
  ])('does not drag after %s', (_case, pointerType) => {
    const { row, content, detach } = mountRow();

    pointer(content, 'pointerdown', 200, { pointerType });
    pointer(content, 'pointermove', 150, { pointerType, buttons: 0 });
    pointer(content, 'pointermove', 100, { pointerType, buttons: 0 });

    expect(content.style.transform).toBe('');
    expect(row).not.toHaveAttribute('data-dragging');
    detach();
  });

  it('settles the row when it loses pointer capture mid-drag', () => {
    const { row, content, detach } = mountRow();

    pointer(content, 'pointerdown', 200);
    pointer(content, 'pointermove', 170);
    pointer(content, 'pointermove', 160);
    pointer(content, 'lostpointercapture', 160);
    pointer(content, 'pointermove', 100);

    expect(row).not.toHaveAttribute('data-dragging');
    expect(content.style.transform).toBe('');
    detach();
  });

  it('settles a row that a tap caught in the middle of its spring', () => {
    jest.useFakeTimers();
    jest.spyOn(window, 'matchMedia').mockReturnValue({ matches: false } as MediaQueryList);
    const { content, detach } = mountRow();

    swipe(content, 200, 100);
    jest.advanceTimersByTime(32);
    tap(content);
    jest.runAllTimers();

    expect(['', `translate3d(${-REVEAL_WIDTH}px, 0, 0)`]).toContain(content.style.transform);
    detach();
    jest.useRealTimers();
  });

  it('reports a row opened by a swipe but not one that springs back', () => {
    const { content, onOpenedBySwipe, detach } = mountRow();

    swipe(content, 200, 180);
    expect(onOpenedBySwipe).not.toHaveBeenCalled();

    swipe(content, 200, 120);
    expect(onOpenedBySwipe).toHaveBeenCalledTimes(1);
    detach();
  });

  describe('peek', () => {
    beforeEach(() => {
      jest.useFakeTimers();
      jest.spyOn(window, 'matchMedia').mockReturnValue({ matches: false } as MediaQueryList);
    });

    afterEach(() => {
      jest.useRealTimers();
    });

    it('slides the row out to show its actions and brings it back', () => {
      const { row, content, peek, detach } = mountRow();

      peek();
      jest.advanceTimersByTime(400);

      expect(row).toHaveAttribute('data-peeking');
      expect(content.style.transform).not.toBe('');

      jest.runAllTimers();

      expect(content.style.transform).toBe('');
      expect(row).not.toHaveAttribute('data-peeking');
      expect(row).not.toHaveAttribute('data-open');
      detach();
    });

    it('lets a tap mid-peek through and puts the row back at once, before the next screen opens', () => {
      const { row, content, peek, detach } = mountRow();
      const click = new MouseEvent('click', { bubbles: true, cancelable: true });

      peek();
      jest.advanceTimersByTime(400);
      pointer(content, 'pointerdown', 0);
      pointer(content, 'pointerup', 0);
      content.dispatchEvent(click);

      expect(click.defaultPrevented).toBe(false);
      expect(content.style.transform).toBe('');
      expect(row).not.toHaveAttribute('data-peeking');
      expect(row).not.toHaveAttribute('data-open');
      detach();
    });

    it('leaves no row pushed aside when the screen is hidden mid-peek', () => {
      const { row, content, peek, detach } = mountRow();

      peek();
      jest.advanceTimersByTime(400);
      detach();

      expect(content.style.transform).toBe('');
      expect(row).not.toHaveAttribute('data-peeking');
    });

    it('does not peek without actions or with reduced motion', () => {
      expect(mountRow(0).canPeek()).toBe(false);
      expect(mountRow().canPeek()).toBe(true);

      jest.spyOn(window, 'matchMedia').mockReturnValue({ matches: true } as MediaQueryList);
      expect(mountRow().canPeek()).toBe(false);
    });
  });
});
