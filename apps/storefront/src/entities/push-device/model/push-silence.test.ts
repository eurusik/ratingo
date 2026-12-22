import { askAboutPush, closePushAsk } from './push-ask';
import {
  canAskOnHome,
  canOfferPush,
  refusePush,
  rememberAsked,
  rememberAskedOnHome,
} from './push-silence';
import { pushState } from './push-state';

const DAY_MS = 24 * 60 * 60 * 1000;
const ask = () => askAboutPush('reply', 'Відгук опубліковано');
const laterBy = (days: number) => jest.advanceTimersByTime(days * DAY_MS);

describe('how often we ask about push', () => {
  beforeEach(() => {
    jest.useFakeTimers({ now: new Date('2026-12-22T12:00:00Z') });
    window.localStorage.clear();
    closePushAsk();
    pushState.write({ status: 'off', isLost: false });
  });

  afterEach(() => jest.useRealTimers());

  it('asks at most once a day when the question was left without an answer', () => {
    expect(ask()).toBe(true);
    rememberAsked();
    expect(ask()).toBe(false);

    laterBy(1);
    expect(ask()).toBe(true);
  });

  it('keeps offering in the notification center on a day it already asked', () => {
    rememberAsked();

    expect(canOfferPush()).toBe(true);
  });

  it('is silent for thirty days after a refusal and for good after the second', () => {
    refusePush();
    laterBy(29);
    expect(canOfferPush()).toBe(false);
    laterBy(1);
    expect(canOfferPush()).toBe(true);

    refusePush();
    laterBy(365);
    expect(canOfferPush()).toBe(false);
  });

  it('asks on the home page only once', () => {
    expect(canAskOnHome()).toBe(true);
    rememberAskedOnHome();
    laterBy(2);

    expect(canAskOnHome()).toBe(false);
    expect(ask()).toBe(true);
  });

  it('asks on an iPhone that only needs the icon', () => {
    pushState.write({ status: 'needs-install', gap: 'browser' });

    expect(ask()).toBe(true);
  });

  it.each([
    { status: 'unknown' },
    { status: 'unavailable' },
    { status: 'on' },
    { status: 'blocked' },
    { status: 'off', isLost: true },
    { status: 'needs-install', gap: 'in-app' },
    { status: 'needs-install', gap: 'old-ios' },
  ] as const)('does not ask when the device is $status', (state) => {
    pushState.write(state);

    expect(ask()).toBe(false);
  });

  it('survives a broken record', () => {
    window.localStorage.setItem('ratingo:push-silence:v1', '{');

    expect(ask()).toBe(true);
  });
});
