import { act, renderHook } from '@testing-library/react';
import { pushState } from './push-state';
import { useCloseSeenBanners } from './shown-banners';

const close = jest.fn();
const visibility = jest.spyOn(document, 'visibilityState', 'get');

const twoUnread = { count: 2, confirmedAt: 1 };
const nothingUnread = { count: 0, confirmedAt: 1 };

type Seen = Parameters<typeof useCloseSeenBanners>[0];

async function show(seen: Seen) {
  const view = renderHook((current: Seen) => useCloseSeenBanners(current), { initialProps: seen });
  await act(async () => {});
  return view;
}

async function comeBack() {
  visibility.mockReturnValue('visible');
  await act(async () => document.dispatchEvent(new Event('visibilitychange')));
}

beforeEach(() => {
  close.mockClear();
  visibility.mockReturnValue('visible');
  pushState.write({ status: 'on' });
  const registration = { getNotifications: () => Promise.resolve([{ close }]) };
  Object.defineProperty(navigator, 'serviceWorker', {
    configurable: true,
    value: { getRegistration: () => Promise.resolve(registration) },
  });
});

describe('banners on the phone', () => {
  it('stay when Ratingo is only opened', async () => {
    await show({ isCenterOpen: false, unread: twoUnread });
    await comeBack();

    expect(close).not.toHaveBeenCalled();
  });

  it('close when the list of notifications opens', async () => {
    const { rerender } = await show({ isCenterOpen: false, unread: twoUnread });

    rerender({ isCenterOpen: true, unread: twoUnread });
    await act(async () => {});

    expect(close).toHaveBeenCalledTimes(1);
  });

  it('close on return to a list that was left open', async () => {
    visibility.mockReturnValue('hidden');
    await show({ isCenterOpen: true, unread: twoUnread });
    expect(close).not.toHaveBeenCalled();

    await comeBack();

    expect(close).toHaveBeenCalledTimes(1);
  });

  it('close once everything is read, also on another device', async () => {
    const { rerender } = await show({ isCenterOpen: false, unread: twoUnread });

    rerender({ isCenterOpen: false, unread: { count: 0, confirmedAt: 2 } });
    await act(async () => {});

    expect(close).toHaveBeenCalledTimes(1);
  });

  it('stay on return until the count is checked again', async () => {
    await show({ isCenterOpen: false, unread: nothingUnread });
    close.mockClear();

    await comeBack();

    expect(close).not.toHaveBeenCalled();
  });
});
