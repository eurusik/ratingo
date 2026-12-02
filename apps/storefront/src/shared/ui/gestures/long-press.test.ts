import { attachLongPress } from './long-press';

function pointer(target: Element, type: string, clientX = 0, pointerType = 'touch') {
  const event = new MouseEvent(type, { bubbles: true, cancelable: true, clientX, clientY: 0 });
  Object.assign(event, { pointerId: 1, isPrimary: true, pointerType });
  target.dispatchEvent(event);
}

function click(target: Element): MouseEvent {
  const event = new MouseEvent('click', { bubbles: true, cancelable: true });
  target.dispatchEvent(event);
  return event;
}

describe('attachLongPress', () => {
  let target: HTMLElement;
  let onLongPress: jest.Mock;
  let detach: () => void;

  beforeEach(() => {
    jest.useFakeTimers();
    target = document.createElement('a');
    document.body.append(target);
    onLongPress = jest.fn();
    detach = attachLongPress(target, onLongPress);
  });

  afterEach(() => {
    detach();
    jest.useRealTimers();
    document.body.innerHTML = '';
  });

  it('fires after a held touch and swallows the click that follows', () => {
    pointer(target, 'pointerdown');
    jest.advanceTimersByTime(600);
    pointer(target, 'pointerup');

    expect(onLongPress).toHaveBeenCalledTimes(1);
    expect(click(target).defaultPrevented).toBe(true);
  });

  it('leaves a short tap as a normal click', () => {
    pointer(target, 'pointerdown');
    jest.advanceTimersByTime(100);
    pointer(target, 'pointerup');
    jest.advanceTimersByTime(600);

    expect(onLongPress).not.toHaveBeenCalled();
    expect(click(target).defaultPrevented).toBe(false);
  });

  it('gives up when the finger moves, so swipes and scrolls win', () => {
    pointer(target, 'pointerdown', 0);
    pointer(target, 'pointermove', 30);
    jest.advanceTimersByTime(600);

    expect(onLongPress).not.toHaveBeenCalled();
  });

  it('ignores the mouse, which has its own menu button', () => {
    pointer(target, 'pointerdown', 0, 'mouse');
    jest.advanceTimersByTime(600);

    expect(onLongPress).not.toHaveBeenCalled();
  });
});
