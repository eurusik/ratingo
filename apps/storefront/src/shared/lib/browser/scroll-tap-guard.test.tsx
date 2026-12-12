import { fireEvent, renderHook } from '@testing-library/react';
import type { PressEvent } from 'react-aria';
import { useScrollSafePress } from './scroll-tap-guard';

function pressOn(target: Element, pointerType: PressEvent['pointerType']): PressEvent {
  return { target, pointerType } as PressEvent;
}

describe('useScrollSafePress', () => {
  let now = 1_000;
  const list = document.createElement('div');
  const row = document.createElement('button');
  const elsewhere = document.createElement('div');

  beforeAll(() => {
    list.append(row);
    document.body.append(list, elsewhere);
  });

  beforeEach(() => {
    now += 10_000;
    jest.spyOn(performance, 'now').mockImplementation(() => now);
  });

  afterEach(() => jest.restoreAllMocks());

  function press(pointerType: PressEvent['pointerType'], afterScrollMs: number, scrolled = list) {
    const onPress = jest.fn();
    const { result } = renderHook(() => useScrollSafePress(onPress));
    fireEvent.scroll(scrolled);
    now += afterScrollMs;
    result.current.onPressStart(pressOn(row, pointerType));
    result.current.onPress(pressOn(row, pointerType));
    return onPress;
  }

  it('ignores the touch that stops the list while it is still scrolling', () => {
    expect(press('touch', 50)).not.toHaveBeenCalled();
    expect(press('touch', 199)).not.toHaveBeenCalled();
  });

  it('lets a touch through once the list has settled', () => {
    expect(press('touch', 200)).toHaveBeenCalledTimes(1);
  });

  it('never blocks a mouse click or a key press', () => {
    expect(press('mouse', 0)).toHaveBeenCalledTimes(1);
    expect(press('keyboard', 0)).toHaveBeenCalledTimes(1);
  });

  it('ignores scrolling in a part of the page that does not hold the row', () => {
    expect(press('touch', 0, elsewhere)).toHaveBeenCalledTimes(1);
  });
});
