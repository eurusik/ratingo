import { act, renderHook } from '@testing-library/react';
import { useRevealNext } from './use-reveal-next';

const NEXT = 147;
const FRAME_MS = 16;

function box(top: number, height: number): DOMRect {
  return {
    top,
    left: 0,
    width: 400,
    height,
    right: 400,
    bottom: top + height,
    x: 0,
    y: top,
    toJSON: () => ({}),
  };
}

function buildSheet() {
  const dialog = document.createElement('div');
  dialog.setAttribute('role', 'dialog');
  const scroller = document.createElement('div');
  scroller.style.overflowY = 'auto';
  const header = document.createElement('div');
  scroller.append(header);
  dialog.append(scroller);
  document.body.append(dialog);
  scroller.getBoundingClientRect = () => box(0, 700);

  return { dialog, scroller, header, reveal: jest.fn(() => true) };
}

describe('useRevealNext', () => {
  let sheet: ReturnType<typeof buildSheet>;

  beforeEach(() => {
    jest.useFakeTimers();
    sheet = buildSheet();
  });

  afterEach(() => {
    jest.useRealTimers();
    sheet.dialog.remove();
  });

  function renderReveal(targetIndex: number | undefined, seasonNumber = 1) {
    return renderHook(
      (props: { targetIndex?: number; seasonNumber: number }) =>
        useRevealNext({
          headerRef: { current: sheet.header },
          reveal: sheet.reveal,
          ...props,
        }),
      { initialProps: { targetIndex, seasonNumber } },
    );
  }

  const settle = () => act(() => jest.advanceTimersByTime(FRAME_MS * 5));

  it('reveals the next episode once the sheet stops moving', () => {
    renderReveal(NEXT);
    settle();

    expect(sheet.reveal).toHaveBeenCalledTimes(1);
    expect(sheet.reveal).toHaveBeenCalledWith(NEXT);
  });

  it('waits while the sheet is still sliding in', () => {
    let top = 700;
    sheet.scroller.getBoundingClientRect = () => box((top = Math.max(0, top - 100)), 700);
    renderReveal(NEXT);
    act(() => jest.advanceTimersByTime(FRAME_MS * 3));

    expect(sheet.reveal).not.toHaveBeenCalled();
    act(() => jest.advanceTimersByTime(FRAME_MS * 10));
    expect(sheet.reveal).toHaveBeenCalledTimes(1);
  });

  it('waits while the sheet has not entered the screen yet', () => {
    sheet.scroller.getBoundingClientRect = () => ({ ...box(0, 700), left: 2000, right: 2400 });
    renderReveal(NEXT);
    settle();

    expect(sheet.reveal).not.toHaveBeenCalled();
  });

  it('reveals when progress arrives after the sheet opened', () => {
    const { rerender } = renderReveal(undefined);
    settle();
    expect(sheet.reveal).not.toHaveBeenCalled();

    rerender({ targetIndex: NEXT, seasonNumber: 1 });
    settle();
    expect(sheet.reveal).toHaveBeenCalledTimes(1);
  });

  it('reveals only once, not after marking episodes', () => {
    const { rerender } = renderReveal(NEXT);
    settle();
    rerender({ targetIndex: NEXT + 1, seasonNumber: 1 });
    settle();

    expect(sheet.reveal).toHaveBeenCalledTimes(1);
  });

  it('gives up when the viewer touches the sheet first', () => {
    renderReveal(NEXT);
    sheet.header.dispatchEvent(new Event('pointerdown', { bubbles: true }));
    settle();

    expect(sheet.reveal).not.toHaveBeenCalled();
  });

  it('keeps going when only a modifier key is pressed', () => {
    renderReveal(NEXT);
    sheet.header.dispatchEvent(new KeyboardEvent('keydown', { key: 'Shift', bubbles: true }));
    settle();

    expect(sheet.reveal).toHaveBeenCalledTimes(1);
  });

  it('gives up when the viewer presses a key', () => {
    renderReveal(NEXT);
    sheet.header.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true }));
    settle();

    expect(sheet.reveal).not.toHaveBeenCalled();
  });

  it('gives up when the viewer switches the season', () => {
    const { rerender } = renderReveal(undefined);
    rerender({ targetIndex: undefined, seasonNumber: 2 });
    rerender({ targetIndex: NEXT, seasonNumber: 1 });
    settle();

    expect(sheet.reveal).not.toHaveBeenCalled();
  });

  it('keeps trying while the list cannot place the row yet', () => {
    sheet.reveal.mockReturnValueOnce(false);
    renderReveal(NEXT);
    settle();

    expect(sheet.reveal).toHaveBeenCalledTimes(2);
    expect(sheet.reveal).toHaveBeenLastCalledWith(NEXT);
  });

  it('waits until the sheet lets the list scroll', () => {
    sheet.scroller.style.overflowY = 'hidden';
    renderReveal(NEXT);
    settle();
    expect(sheet.reveal).not.toHaveBeenCalled();

    sheet.scroller.style.overflowY = 'auto';
    settle();
    expect(sheet.reveal).toHaveBeenCalledTimes(1);
  });

  it('stops waiting when the list never becomes scrollable', () => {
    sheet.scroller.style.overflowY = 'hidden';
    renderReveal(NEXT);
    act(() => jest.advanceTimersByTime(3000));
    sheet.scroller.style.overflowY = 'auto';
    settle();

    expect(sheet.reveal).not.toHaveBeenCalled();
  });
});
