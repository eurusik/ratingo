import { renderHook } from '@testing-library/react';
import { useUnreadOnIcon, type ConfirmedUnread } from './app-badge';
import { pushState } from './push-state';

const setAppBadge = jest.fn().mockResolvedValue(undefined);

describe('useUnreadOnIcon', () => {
  const show = (unread: ConfirmedUnread | null) =>
    renderHook((current: ConfirmedUnread | null) => useUnreadOnIcon(current), {
      initialProps: unread,
    });

  beforeEach(() => {
    setAppBadge.mockClear();
    Object.assign(navigator, { setAppBadge });
    pushState.write({ status: 'on' });
  });

  it('corrects the icon after every check, even when the count is the same', () => {
    const { rerender } = show({ count: 0, confirmedAt: 1 });
    rerender({ count: 0, confirmedAt: 2 });

    expect(setAppBadge.mock.calls).toEqual([[0], [0]]);
  });

  it('does not blink through zero between checks', () => {
    const { rerender } = show({ count: 2, confirmedAt: 1 });
    rerender({ count: 3, confirmedAt: 2 });

    expect(setAppBadge.mock.calls).toEqual([[2], [3]]);
  });

  it('clears the icon when there is nobody to count for', () => {
    const { rerender } = show({ count: 2, confirmedAt: 1 });
    rerender(null);

    expect(setAppBadge).toHaveBeenLastCalledWith(0);
  });
});
