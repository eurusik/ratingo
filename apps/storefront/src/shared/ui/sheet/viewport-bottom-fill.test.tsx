import { act, render } from '@testing-library/react';
import { ViewportBottomFill } from '@ratingo/ui/overlay';

const SCREEN_HEIGHT = 874;
const PANEL_TOP = 74;
const EDGE_HEIGHT = 12;
const LEFTOVER_HEIGHT = 68;

const rectBetween = (top: number, bottom: number) => ({ top, bottom }) as DOMRect;

function drawEdgeEndingAt(bottom: number) {
  jest.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function measure(
    this: HTMLElement,
  ) {
    return this.classList.contains('viewport-bottom-edge')
      ? rectBetween(bottom - EDGE_HEIGHT, bottom)
      : rectBetween(PANEL_TOP, SCREEN_HEIGHT);
  });
}

function openPanel(): HTMLElement {
  render(
    <div className="sheet__dialog">
      <ViewportBottomFill tone="panel" />
    </div>,
  );
  act(() => {
    jest.advanceTimersByTime(50);
  });
  return document.querySelector<HTMLElement>('.viewport-bottom-edge')!;
}

describe('ViewportBottomFill', () => {
  const originalInnerHeight = window.innerHeight;

  beforeEach(() => {
    jest.useFakeTimers();
    Object.defineProperty(window, 'innerHeight', { value: SCREEN_HEIGHT, configurable: true });
  });

  afterEach(() => {
    jest.restoreAllMocks();
    jest.useRealTimers();
    Object.defineProperty(window, 'innerHeight', {
      value: originalInnerHeight,
      configurable: true,
    });
  });

  it('covers the strip at the bottom of the screen', () => {
    drawEdgeEndingAt(SCREEN_HEIGHT);
    expect(openPanel()).toBeVisible();
  });

  it('hides the strip when iOS has lifted it over the buttons of the panel', () => {
    drawEdgeEndingAt(SCREEN_HEIGHT - LEFTOVER_HEIGHT);
    expect(openPanel()).not.toBeVisible();
  });
});
