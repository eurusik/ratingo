import { act, render, screen } from '@testing-library/react';
import { useKeyboardHeight } from '@ratingo/ui/overlay';

const SCREEN_HEIGHT = 874;
const KEYBOARD_HEIGHT = 300;
const LEFTOVER_HEIGHT = 68;

function stubViewport() {
  const viewport = Object.assign(new EventTarget(), {
    height: SCREEN_HEIGHT,
    offsetTop: 0,
    scale: 1,
  });
  Object.defineProperty(window, 'visualViewport', { value: viewport, configurable: true });
  Object.defineProperty(window, 'innerHeight', { value: SCREEN_HEIGHT, configurable: true });
  return {
    coverBottom(height: number) {
      viewport.height = SCREEN_HEIGHT - height;
      act(() => {
        viewport.dispatchEvent(new Event('resize'));
      });
    },
  };
}

function Screen() {
  return (
    <>
      <output>{useKeyboardHeight()}</output>
      <input aria-label="text" />
      <input aria-label="switch" type="checkbox" />
      <textarea aria-label="review" />
      <button type="button">save</button>
    </>
  );
}

const focus = (name: string) => act(() => screen.getByLabelText(name).focus());
const keyboardHeight = () => Number(screen.getByRole('status').textContent);

describe('useKeyboardHeight', () => {
  const original = {
    visualViewport: Object.getOwnPropertyDescriptor(window, 'visualViewport'),
    innerHeight: Object.getOwnPropertyDescriptor(window, 'innerHeight'),
  };

  afterEach(() => {
    if (original.visualViewport) {
      Object.defineProperty(window, 'visualViewport', original.visualViewport);
    } else {
      Reflect.deleteProperty(window, 'visualViewport');
    }
    if (original.innerHeight) Object.defineProperty(window, 'innerHeight', original.innerHeight);
  });

  it.each(['text', 'review'])('follows the keyboard while the %s field has focus', (name) => {
    const viewport = stubViewport();
    render(<Screen />);
    focus(name);
    viewport.coverBottom(KEYBOARD_HEIGHT);
    expect(keyboardHeight()).toBe(KEYBOARD_HEIGHT);
  });

  it('sees a keyboard that resized the viewport before the field got focus', () => {
    const viewport = stubViewport();
    render(<Screen />);
    viewport.coverBottom(KEYBOARD_HEIGHT);
    focus('text');
    expect(keyboardHeight()).toBe(KEYBOARD_HEIGHT);
  });

  it('ignores the height that iOS keeps after the keyboard is gone', () => {
    const viewport = stubViewport();
    render(<Screen />);
    focus('text');
    viewport.coverBottom(KEYBOARD_HEIGHT);
    act(() => screen.getByRole('button').focus());
    viewport.coverBottom(LEFTOVER_HEIGHT);
    expect(keyboardHeight()).toBe(0);
  });

  it('keeps the layout under the finger while a tap on a button takes focus', () => {
    const viewport = stubViewport();
    const { rerender } = render(<Screen />);
    focus('text');
    viewport.coverBottom(KEYBOARD_HEIGHT);
    act(() => screen.getByRole('button').focus());
    rerender(<Screen />);
    expect(keyboardHeight()).toBe(KEYBOARD_HEIGHT);
  });

  it('ignores the leftover height when a switch has focus', () => {
    const viewport = stubViewport();
    render(<Screen />);
    focus('switch');
    viewport.coverBottom(LEFTOVER_HEIGHT);
    expect(keyboardHeight()).toBe(0);
  });

  it('starts from zero for a screen that opens while the keyboard is still closing', () => {
    const viewport = stubViewport();
    viewport.coverBottom(KEYBOARD_HEIGHT);
    render(<Screen />);
    expect(keyboardHeight()).toBe(0);
  });
});
