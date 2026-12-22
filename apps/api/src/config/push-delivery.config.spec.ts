import { resolvePushDeliveryConfig } from './push-delivery.config';

describe('push-delivery.config', () => {
  it.each([
    ['one minute when nothing is set', undefined, 1],
    ['one minute when the value is blank', ' ', 1],
    ['the set number of minutes', '3', 3],
    ['no wait at all with zero', '0', 0],
  ])('gives %s', (_case, value, minutes) => {
    expect(resolvePushDeliveryConfig({ PUSH_REPLY_WAIT_MINUTES: value })).toEqual({
      replyWaitMinutes: minutes,
    });
  });
});
