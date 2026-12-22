import { isTappedBannerWaiting, rememberTappedBanner } from '@/shared/push';
import { handlePushEvents } from './push-events';

jest.mock('@/shared/push', () => ({
  TAPPED_BANNER_MESSAGE: 'tapped-banner',
  rememberTappedBanner: jest.fn(),
  isTappedBannerWaiting: jest.fn(),
}));

const ORIGIN = 'https://ratingo.top';
const REPLY_URL = `${ORIGIN}/shows/andor/reviews#thread=r-1&notification=n-1`;
const MESSAGE = {
  notification: {
    title: 'sofiia відповідає',
    body: 'Андор: Дякую',
    navigate: REPLY_URL,
    tag: 'thread-r-1',
    data: { unreadCount: 2 },
  },
};

function openWindow(overrides = {}) {
  const page = {
    focused: false,
    focus: jest.fn(),
    navigate: jest.fn(),
    postMessage: jest.fn(),
    ...overrides,
  };
  page.focus.mockResolvedValue(page);
  page.navigate.mockResolvedValue(page);
  return page;
}

function setup(windows: ReturnType<typeof openWindow>[] = []) {
  const handlers = new Map<string, (event: unknown) => void>();
  const worker = {
    location: { origin: ORIGIN },
    navigator: { setAppBadge: jest.fn().mockResolvedValue(undefined) },
    registration: {
      getNotifications: jest.fn().mockResolvedValue([]),
      showNotification: jest.fn().mockResolvedValue(undefined),
    },
    clients: { matchAll: jest.fn().mockResolvedValue(windows), openWindow: jest.fn() },
    addEventListener: (name: string, handler: (event: unknown) => void) =>
      handlers.set(name, handler),
  };
  handlePushEvents(worker as unknown as ServiceWorkerGlobalScope);
  const dispatch = async (name: string, event: object) => {
    let work: Promise<unknown> = Promise.resolve();
    handlers.get(name)?.({ ...event, waitUntil: (promise: Promise<unknown>) => (work = promise) });
    await work;
  };
  return { worker, dispatch };
}

describe('a push message', () => {
  it('shows a banner and puts the unread count on the icon', async () => {
    const { worker, dispatch } = setup();

    await dispatch('push', { data: { json: () => MESSAGE } });

    expect(worker.registration.showNotification).toHaveBeenCalledWith(
      'sofiia відповідає',
      expect.objectContaining({
        body: 'Андор: Дякую',
        tag: 'thread-r-1',
        data: { url: REPLY_URL },
      }),
    );
    expect(worker.navigator.setAppBadge).toHaveBeenCalledWith(2);
  });

  it('reads the notification Safari has already parsed', async () => {
    const { worker, dispatch } = setup();

    await dispatch('push', { data: null, notification: MESSAGE.notification });

    expect(worker.registration.showNotification).toHaveBeenCalledWith(
      'sofiia відповідає',
      expect.anything(),
    );
  });

  it('always shows something, because a silent push costs the subscription', async () => {
    jest.spyOn(console, 'error').mockImplementation(() => {});
    const { worker, dispatch } = setup();

    await dispatch('push', {
      data: {
        json: () => {
          throw new SyntaxError('broken');
        },
      },
    });

    expect(worker.registration.showNotification).toHaveBeenCalledWith('Ratingo', expect.anything());
  });

  it('closes the banner it replaces', async () => {
    const { worker, dispatch } = setup();
    const older = { close: jest.fn() };
    worker.registration.getNotifications.mockResolvedValue([older]);

    await dispatch('push', { data: { json: () => MESSAGE } });

    expect(older.close).toHaveBeenCalled();
  });
});

describe('a tap on the banner', () => {
  beforeEach(() => {
    jest.useFakeTimers({ advanceTimers: 100 });
    jest.mocked(rememberTappedBanner).mockReset().mockResolvedValue(undefined);
    jest.mocked(isTappedBannerWaiting).mockReset().mockResolvedValue(true);
  });

  afterEach(() => jest.useRealTimers());

  const tapped = () => ({ notification: { close: jest.fn(), data: { url: REPLY_URL } } });

  it('brings the open Ratingo to the page of the banner', async () => {
    const background = openWindow();
    const current = openWindow({ focused: true });
    const { worker, dispatch } = setup([background, current]);

    await dispatch('notificationclick', tapped());

    expect(current.navigate).toHaveBeenCalledWith(REPLY_URL);
    expect(background.navigate).not.toHaveBeenCalled();
    expect(worker.clients.openWindow).not.toHaveBeenCalled();
  });

  it('leaves the move to an open page that answers', async () => {
    jest.mocked(isTappedBannerWaiting).mockResolvedValue(false);
    const page = openWindow();
    const { dispatch } = setup([page]);

    await dispatch('notificationclick', tapped());

    expect(rememberTappedBanner).toHaveBeenCalledWith(REPLY_URL);
    expect(page.postMessage).toHaveBeenCalledWith('tapped-banner');
    expect(page.navigate).not.toHaveBeenCalled();
  });

  it('moves the page itself when the address could not be remembered', async () => {
    jest.mocked(rememberTappedBanner).mockRejectedValue(new Error('no storage'));
    const page = openWindow();
    const { dispatch } = setup([page]);

    await dispatch('notificationclick', tapped());

    expect(page.navigate).toHaveBeenCalledWith(REPLY_URL);
  });

  it('moves the page itself when the answer cannot be checked', async () => {
    jest.mocked(isTappedBannerWaiting).mockRejectedValue(new Error('no storage'));
    const logged = jest.spyOn(console, 'error').mockImplementation(() => undefined);
    const page = openWindow();
    const { dispatch } = setup([page]);

    await dispatch('notificationclick', tapped());

    expect(page.navigate).toHaveBeenCalledWith(REPLY_URL);
    expect(logged).toHaveBeenCalled();
    logged.mockRestore();
  });

  it('opens Ratingo when it is closed', async () => {
    const { worker, dispatch } = setup();

    await dispatch('notificationclick', tapped());

    expect(worker.clients.openWindow).toHaveBeenCalledWith(REPLY_URL);
  });

  it('opens a new window when the open one cannot be moved', async () => {
    const page = openWindow();
    page.navigate.mockRejectedValue(new TypeError('not controlled'));
    const { worker, dispatch } = setup([page]);

    await dispatch('notificationclick', tapped());

    expect(worker.clients.openWindow).toHaveBeenCalledWith(REPLY_URL);
  });
});
