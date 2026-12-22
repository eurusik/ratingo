import { act, renderHook } from '@testing-library/react';
import { openDocumentLocation } from '@/shared/lib';
import { takeTappedBanner } from '@/shared/push';
import { useOpenTappedBanner } from './open-tapped-banner';

jest.mock('@/shared/lib', () => ({ openDocumentLocation: jest.fn() }));
jest.mock('@/shared/push', () => ({
  TAPPED_BANNER_MESSAGE: 'tapped-banner',
  takeTappedBanner: jest.fn(),
}));

const REPLY_URL = 'https://ratingo.top/shows/andor/reviews#thread=r-1&notification=n-1';
const taken = jest.mocked(takeTappedBanner);
const serviceWorker = new EventTarget();

const openPage = async () => {
  renderHook(() => useOpenTappedBanner());
  await act(async () => {});
};

beforeEach(() => {
  jest.mocked(openDocumentLocation).mockReset();
  taken.mockReset().mockResolvedValue(null);
  Object.defineProperty(navigator, 'serviceWorker', { configurable: true, value: serviceWorker });
  Object.defineProperty(window, 'caches', { configurable: true, value: {} });
});

describe('the page of a tapped banner', () => {
  it('opens when Ratingo started on the home page instead', async () => {
    taken.mockResolvedValueOnce(REPLY_URL);

    await openPage();

    expect(openDocumentLocation).toHaveBeenCalledWith(REPLY_URL);
  });

  it('is not loaded twice when Ratingo already started on it', async () => {
    taken.mockResolvedValueOnce(window.location.href);

    await openPage();

    expect(takeTappedBanner).toHaveBeenCalled();
    expect(openDocumentLocation).not.toHaveBeenCalled();
  });

  it('opens when a sleeping Ratingo comes back to the screen', async () => {
    await openPage();
    taken.mockResolvedValueOnce(REPLY_URL);

    await act(async () => document.dispatchEvent(new Event('visibilitychange')));

    expect(openDocumentLocation).toHaveBeenCalledWith(REPLY_URL);
  });

  it('opens when the tap is told to an open Ratingo', async () => {
    await openPage();
    taken.mockResolvedValueOnce(REPLY_URL);

    await act(async () =>
      serviceWorker.dispatchEvent(new MessageEvent('message', { data: 'tapped-banner' })),
    );

    expect(openDocumentLocation).toHaveBeenCalledWith(REPLY_URL);
  });
});
