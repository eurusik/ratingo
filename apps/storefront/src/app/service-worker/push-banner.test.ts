import { notificationIn, toPushBanner, urlOnSite } from './push-banner';

const ORIGIN = 'https://ratingo.top';

describe('toPushBanner', () => {
  it('reads what the server sent', () => {
    const banner = toPushBanner(
      {
        title: 'Нова відповідь від sofiia',
        body: 'Андор: Дякую',
        navigate: `${ORIGIN}/shows/andor/reviews#thread=r-1&notification=n-1`,
        lang: 'uk',
        tag: 'thread-r-1',
        data: { unreadCount: 3 },
      },
      ORIGIN,
    );

    expect(banner).toEqual({
      title: 'Нова відповідь від sofiia',
      body: 'Андор: Дякую',
      url: `${ORIGIN}/shows/andor/reviews#thread=r-1&notification=n-1`,
      lang: 'uk',
      tag: 'thread-r-1',
      unreadCount: 3,
    });
  });

  it('still has something to show when the message cannot be read', () => {
    expect(toPushBanner(undefined, ORIGIN)).toMatchObject({
      title: 'Ratingo',
      url: `${ORIGIN}/notifications`,
      unreadCount: null,
    });
  });
});

describe('urlOnSite', () => {
  it.each(['https://evil.example/login', 'javascript:alert(1)', 'https://', 7])(
    'opens the notification center instead of %s',
    (address) => {
      expect(urlOnSite(address, ORIGIN)).toBe(`${ORIGIN}/notifications`);
    },
  );
});

describe('notificationIn', () => {
  it.each([null, 'text', {}])('finds nothing in %j', (message) => {
    expect(notificationIn(message)).toBeUndefined();
  });
});
