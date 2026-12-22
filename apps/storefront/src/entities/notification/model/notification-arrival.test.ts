import fc from 'fast-check';
import { notificationArrival } from './notification-arrival';

const START = Date.parse('2026-12-22T07:00:00.000Z');
const at = (minute: number) => new Date(START + minute * 60_000).toISOString();
const unread = (unreadCount: number, minute: number) => ({
  unreadCount,
  countOnServer: unreadCount,
  latestUnreadAt: at(minute),
});
const NOTHING_UNREAD = { unreadCount: 0, countOnServer: 0, latestUnreadAt: null };

describe('notificationArrival', () => {
  beforeEach(() => notificationArrival.forget());

  it('does not take the first loaded count for something new', () => {
    expect(notificationArrival.observe(unread(3, 0))).toBe(false);
    expect(notificationArrival.isWaiting()).toBe(false);
  });

  it('waits for the bell once something newer comes', () => {
    notificationArrival.observe(unread(3, 0));

    expect(notificationArrival.observe(unread(4, 1))).toBe(true);
    expect(notificationArrival.isWaiting()).toBe(true);
  });

  it('notices the very first notification of a person who had none', () => {
    notificationArrival.observe(NOTHING_UNREAD);

    expect(notificationArrival.observe(unread(1, 0))).toBe(true);
  });

  it('notices another reply in a thread that is already unread', () => {
    notificationArrival.observe(unread(1, 0));

    expect(notificationArrival.observe(unread(1, 1))).toBe(true);
  });

  it('stays calm when a failed read brings the old count back', () => {
    notificationArrival.observe(unread(2, 5));
    notificationArrival.observe({ ...unread(2, 5), unreadCount: 1 });

    expect(notificationArrival.observe(unread(2, 5))).toBe(false);
    expect(notificationArrival.isWaiting()).toBe(false);
  });

  it('notices a reply that was saved late, with a time before what is already seen', () => {
    notificationArrival.observe(unread(1, 5));

    expect(notificationArrival.observe(unread(2, 5))).toBe(true);
    expect(notificationArrival.isWaiting()).toBe(true);
  });

  it('notices a late reply after everything was read', () => {
    notificationArrival.observe(unread(1, 5));
    notificationArrival.observe(NOTHING_UNREAD);

    expect(notificationArrival.observe(unread(1, 3))).toBe(true);
  });

  it('does not announce a late reply that the center has already shown', () => {
    notificationArrival.observe(unread(1, 5));
    const closeCenter = notificationArrival.openCenter();
    notificationArrival.markSeen(at(5), 2);
    closeCenter();

    expect(notificationArrival.observe(unread(2, 5))).toBe(false);
  });

  it('gives one motion for several arrivals', () => {
    notificationArrival.observe(unread(1, 0));
    notificationArrival.observe(unread(3, 1));
    notificationArrival.observe(unread(5, 2));

    expect(notificationArrival.take()).toBe(true);
    expect(notificationArrival.take()).toBe(false);
  });

  it('cancels the waiting motion when the center opens', () => {
    notificationArrival.observe(unread(1, 0));
    notificationArrival.observe(unread(2, 1));

    const closeCenter = notificationArrival.openCenter();
    closeCenter();

    expect(notificationArrival.take()).toBe(false);
  });

  it('refreshes but does not move while the center is open', () => {
    notificationArrival.observe(unread(1, 0));
    const closeCenter = notificationArrival.openCenter();

    expect(notificationArrival.observe(unread(2, 1))).toBe(true);
    closeCenter();

    expect(notificationArrival.isWaiting()).toBe(false);
  });

  it('does not announce what the center has already shown', () => {
    notificationArrival.observe(unread(1, 0));
    const closeCenter = notificationArrival.openCenter();
    notificationArrival.markSeen(at(4), 2);
    closeCenter();

    expect(notificationArrival.observe(unread(2, 4))).toBe(false);
    expect(notificationArrival.observe(unread(3, 5))).toBe(true);
  });

  it('cancels the waiting motion when nothing is unread any more', () => {
    notificationArrival.observe(unread(1, 0));
    notificationArrival.observe(unread(2, 1));
    notificationArrival.observe(NOTHING_UNREAD);

    expect(notificationArrival.isWaiting()).toBe(false);
  });

  it('starts over for another user', () => {
    notificationArrival.observe(unread(1, 0));
    notificationArrival.observe(unread(2, 1));
    notificationArrival.forget();

    expect(notificationArrival.isWaiting()).toBe(false);
    expect(notificationArrival.observe(unread(7, 9))).toBe(false);
  });

  it('works with an API that does not send the time yet', () => {
    const withoutTime = { unreadCount: 2, countOnServer: 2 } as unknown as Parameters<
      typeof notificationArrival.observe
    >[0];
    notificationArrival.observe(withoutTime);

    expect(notificationArrival.observe(withoutTime)).toBe(false);
  });

  it('announces a moment only when it is later than everything seen before', () => {
    fc.assert(
      fc.property(fc.array(fc.nat({ max: 50 }), { minLength: 1 }), (minutes) => {
        notificationArrival.forget();
        const [first, ...rest] = minutes;
        notificationArrival.observe(unread(1, first));
        let latestSeen = first;
        for (const minute of rest) {
          expect(notificationArrival.observe(unread(1, minute))).toBe(minute > latestSeen);
          latestSeen = Math.max(latestSeen, minute);
        }
      }),
    );
  });
});
