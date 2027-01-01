import '@testing-library/jest-dom';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { Button } from '@heroui/react';
import { TouchStopsScrollGuard } from '@ratingo/ui/overlay';

class TouchPointerEvent extends MouseEvent {
  readonly pointerId = 1;
  readonly pointerType = 'touch';
  readonly isPrimary = true;
}

const FRAME_MS = 16;
const REST_MS = 150;
const REACT_ARIA_OWN_CLICK_MS = 80;

describe('touch that stops a moving list', () => {
  let now = 0;
  const onPick = jest.fn();
  const onOpen = jest.fn();
  const onPublish = jest.fn();

  beforeEach(() => {
    now = 1000;
    Object.assign(window, { PointerEvent: TouchPointerEvent });
    jest.clearAllMocks();
    jest.spyOn(performance, 'now').mockImplementation(() => now);
    render(
      <div data-testid="list">
        <TouchStopsScrollGuard />
        <Button onPress={onPick}>Фон 1</Button>
        <button type="button" onClick={onOpen}>
          Відкрити
        </button>
        <div style={{ position: 'sticky' }}>
          <button type="button" onClick={onPublish}>
            Опублікувати
          </button>
        </div>
      </div>,
    );
  });

  afterEach(() => {
    jest.useRealTimers();
    jest.restoreAllMocks();
    Reflect.deleteProperty(window, 'PointerEvent');
  });

  const scrollFor = (target: Node, frames: number) => {
    for (let frame = 0; frame < frames; frame += 1) {
      now += FRAME_MS;
      fireEvent.scroll(target);
    }
  };

  const flick = (target: Node, glideFrames: number) => {
    fireEvent.touchStart(screen.getByTestId('list'), { touches: [{}] });
    scrollFor(target, 3);
    fireEvent.touchEnd(screen.getByTestId('list'), { touches: [] });
    scrollFor(target, glideFrames);
  };

  const touchDown = (button: HTMLElement) => {
    fireEvent(button, new TouchPointerEvent('pointerdown', { bubbles: true }));
    fireEvent.touchStart(button, { touches: [{}] });
  };

  const touchUp = (button: HTMLElement) => {
    now += FRAME_MS;
    fireEvent(button, new TouchPointerEvent('pointerup', { bubbles: true }));
    fireEvent.touchEnd(button, { touches: [] });
  };

  const tap = (name: string) => {
    const button = screen.getByRole('button', { name });
    touchDown(button);
    touchUp(button);
    fireEvent.click(button);
  };

  it('only stops the list and presses nothing under the finger', () => {
    flick(screen.getByTestId('list'), 20);

    tap('Відкрити');

    expect(onOpen).not.toHaveBeenCalled();
  });

  it.each([
    { state: 'moving', restMs: 0, presses: 0 },
    { state: 'still', restMs: REST_MS, presses: 1 },
  ])(
    'gives $presses presses on a $state list when the browser sends no click',
    ({ restMs, presses }) => {
      jest.useFakeTimers({ doNotFake: ['performance'] });
      const button = screen.getByRole('button', { name: 'Фон 1' });
      flick(screen.getByTestId('list'), 20);
      now += restMs;

      touchDown(button);
      touchUp(button);
      act(() => jest.advanceTimersByTime(REACT_ARIA_OWN_CLICK_MS));

      expect(onPick).toHaveBeenCalledTimes(presses);
    },
  );

  it('lets a swipe that starts on a moving list go on until the finger leaves', () => {
    const cancelled = jest.fn();
    const button = screen.getByRole('button', { name: 'Фон 1' });
    button.addEventListener('pointercancel', cancelled);
    flick(screen.getByTestId('list'), 20);

    touchDown(button);
    expect(cancelled).not.toHaveBeenCalled();

    touchUp(button);
    expect(cancelled).toHaveBeenCalledTimes(1);
  });

  it('presses again with the next touch', () => {
    flick(screen.getByTestId('list'), 20);
    tap('Відкрити');
    now += REST_MS;

    tap('Відкрити');

    expect(onOpen).toHaveBeenCalledTimes(1);
  });

  it('presses once the list has come to rest', () => {
    flick(screen.getByTestId('list'), 20);
    now += REST_MS;

    tap('Відкрити');
    tap('Фон 1');

    expect(onOpen).toHaveBeenCalledTimes(1);
    expect(onPick).toHaveBeenCalledTimes(1);
  });

  it('works for the page itself', () => {
    flick(document, 20);

    tap('Відкрити');

    expect(onOpen).not.toHaveBeenCalled();
  });

  it('keeps bars that stay in place above a moving page working', () => {
    flick(document, 20);

    tap('Опублікувати');

    expect(onPublish).toHaveBeenCalledTimes(1);
  });

  it('ignores movement that no finger started', () => {
    scrollFor(screen.getByTestId('list'), 20);

    tap('Відкрити');

    expect(onOpen).toHaveBeenCalledTimes(1);
  });

  it('ignores movement of another list', () => {
    const other = document.createElement('div');
    document.body.append(other);
    flick(other, 20);

    tap('Відкрити');

    expect(onOpen).toHaveBeenCalledTimes(1);
    other.remove();
  });
});
