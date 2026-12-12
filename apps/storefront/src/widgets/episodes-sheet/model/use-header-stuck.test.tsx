import { act, renderHook } from '@testing-library/react';
import { useHeaderStuck } from './use-header-stuck';

function buildSheet() {
  const dialog = document.createElement('div');
  dialog.setAttribute('role', 'dialog');
  const scroller = document.createElement('div');
  scroller.style.paddingTop = '8px';
  const header = document.createElement('div');
  scroller.append(header);
  dialog.append(scroller);
  document.body.append(dialog);
  return { dialog, scroller, header };
}

function scrollTo(scroller: HTMLElement, top: number) {
  act(() => {
    scroller.scrollTop = top;
    scroller.dispatchEvent(new Event('scroll'));
  });
}

describe('useHeaderStuck', () => {
  it('shows the line only once the list scrolls past its top padding', () => {
    const { dialog, scroller, header } = buildSheet();
    const headerRef = { current: header };
    const { result } = renderHook(() => useHeaderStuck(headerRef));

    scrollTo(scroller, 6);
    expect(result.current).toBe(false);
    scrollTo(scroller, 400);
    expect(result.current).toBe(true);
    scrollTo(scroller, 0);
    expect(result.current).toBe(false);
    dialog.remove();
  });

  it('keeps tracking after the header remounts', () => {
    const { dialog, scroller, header } = buildSheet();
    const headerRef = { current: header };
    const { result } = renderHook(() => useHeaderStuck(headerRef));

    const remounted = document.createElement('div');
    header.replaceWith(remounted);
    headerRef.current = remounted;
    scrollTo(scroller, 400);

    expect(result.current).toBe(true);
    dialog.remove();
  });
});
