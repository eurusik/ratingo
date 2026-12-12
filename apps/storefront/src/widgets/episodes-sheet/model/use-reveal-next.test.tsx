import { act, renderHook } from '@testing-library/react';
import { useRevealNext } from './use-reveal-next';

const NEXT_ROW = '[data-episode-key="1-148"]';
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
  const list = document.createElement('ul');
  const row = document.createElement('li');
  row.dataset.episodeKey = '1-148';
  list.append(row);
  scroller.append(header, list);
  dialog.append(scroller);
  document.body.append(dialog);

  Object.defineProperty(scroller, 'clientHeight', { value: 700 });
  Object.defineProperty(scroller, 'scrollHeight', { value: 20000 });
  Object.defineProperty(header, 'offsetHeight', { value: 140 });
  scroller.getBoundingClientRect = () => box(0, 700);
  row.getBoundingClientRect = () => box(6000, 60);
  const scrollTo = jest.fn();
  scroller.scrollTo = scrollTo as typeof scroller.scrollTo;

  return { dialog, scroller, header, list, row, scrollTo };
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

  function renderReveal(nextRowSelector: string | undefined, seasonNumber = 1) {
    return renderHook(
      (props: { nextRowSelector?: string; seasonNumber: number }) =>
        useRevealNext({
          listRef: { current: sheet.list },
          headerRef: { current: sheet.header },
          ...props,
        }),
      { initialProps: { nextRowSelector, seasonNumber } },
    );
  }

  const settle = () => act(() => jest.advanceTimersByTime(FRAME_MS * 5));

  it('scrolls smoothly to the next episode once the sheet stops moving', () => {
    renderReveal(NEXT_ROW);
    settle();

    expect(sheet.scrollTo).toHaveBeenCalledTimes(1);
    expect(sheet.scrollTo).toHaveBeenCalledWith({ top: 5692, behavior: 'smooth' });
  });

  it('waits while the sheet is still sliding in', () => {
    let top = 700;
    sheet.scroller.getBoundingClientRect = () => box((top = Math.max(0, top - 100)), 700);
    renderReveal(NEXT_ROW);
    act(() => jest.advanceTimersByTime(FRAME_MS * 3));

    expect(sheet.scrollTo).not.toHaveBeenCalled();
    act(() => jest.advanceTimersByTime(FRAME_MS * 10));
    expect(sheet.scrollTo).toHaveBeenCalledTimes(1);
  });

  it('waits while the sheet has not entered the screen yet', () => {
    sheet.scroller.getBoundingClientRect = () => ({ ...box(0, 700), left: 2000, right: 2400 });
    renderReveal(NEXT_ROW);
    settle();

    expect(sheet.scrollTo).not.toHaveBeenCalled();
  });

  it('leaves the list alone when the next episode is already in view', () => {
    sheet.row.getBoundingClientRect = () => box(300, 60);
    renderReveal(NEXT_ROW);
    settle();

    expect(sheet.scrollTo).not.toHaveBeenCalled();
  });

  it('scrolls when progress arrives after the sheet opened', () => {
    const { rerender } = renderReveal(undefined);
    settle();
    expect(sheet.scrollTo).not.toHaveBeenCalled();

    rerender({ nextRowSelector: NEXT_ROW, seasonNumber: 1 });
    settle();
    expect(sheet.scrollTo).toHaveBeenCalledTimes(1);
  });

  it('scrolls only once, not after marking episodes', () => {
    const { rerender } = renderReveal(NEXT_ROW);
    settle();
    rerender({ nextRowSelector: '[data-episode-key="1-149"]', seasonNumber: 1 });
    settle();

    expect(sheet.scrollTo).toHaveBeenCalledTimes(1);
  });

  it('gives up when the viewer touches the sheet first', () => {
    renderReveal(NEXT_ROW);
    sheet.list.dispatchEvent(new Event('pointerdown', { bubbles: true }));
    settle();

    expect(sheet.scrollTo).not.toHaveBeenCalled();
  });

  it('keeps going when only a modifier key is pressed', () => {
    renderReveal(NEXT_ROW);
    sheet.list.dispatchEvent(new KeyboardEvent('keydown', { key: 'Shift', bubbles: true }));
    settle();

    expect(sheet.scrollTo).toHaveBeenCalledTimes(1);
  });

  it('gives up when the viewer presses a key', () => {
    renderReveal(NEXT_ROW);
    sheet.list.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true }));
    settle();

    expect(sheet.scrollTo).not.toHaveBeenCalled();
  });

  it('gives up when the viewer switches the season', () => {
    const { rerender } = renderReveal(undefined);
    rerender({ nextRowSelector: undefined, seasonNumber: 2 });
    rerender({ nextRowSelector: NEXT_ROW, seasonNumber: 1 });
    settle();

    expect(sheet.scrollTo).not.toHaveBeenCalled();
  });

  it('stops waiting when the row never appears', () => {
    sheet.row.remove();
    renderReveal(NEXT_ROW);
    act(() => jest.advanceTimersByTime(3000));
    sheet.list.append(sheet.row);
    settle();

    expect(sheet.scrollTo).not.toHaveBeenCalled();
  });
});
