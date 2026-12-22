import { generateVAPIDKeys } from 'web-push';

import { resolveWebPushConfig } from './web-push.config';

const keys = generateVAPIDKeys();
const ENV = {
  VAPID_PUBLIC_KEY: keys.publicKey,
  VAPID_PRIVATE_KEY: keys.privateKey,
  VAPID_SUBJECT: 'https://ratingo.test',
};

describe('web-push.config', () => {
  it('is on with a generated pair and a subject', () => {
    expect(resolveWebPushConfig(ENV)).toEqual({
      vapid: { ...keys, subject: ENV.VAPID_SUBJECT },
      disabledReason: null,
    });
  });

  it('is silently off when nothing is set', () => {
    expect(resolveWebPushConfig({})).toEqual({ vapid: null, disabledReason: null });
    expect(resolveWebPushConfig({ VAPID_PUBLIC_KEY: '  ' }).disabledReason).toBeNull();
  });

  it.each([
    ['a missing private key', { VAPID_PRIVATE_KEY: '' }, /VAPID_PRIVATE_KEY/],
    ['swapped keys', { VAPID_PUBLIC_KEY: keys.privateKey }, /VAPID_PUBLIC_KEY/],
    ['a bare email as the subject', { VAPID_SUBJECT: 'me@ratingo.test' }, /VAPID_SUBJECT/],
  ])('names the reason for %s without printing a key', (_case, change, reason) => {
    const config = resolveWebPushConfig({ ...ENV, ...change });
    expect(config.vapid).toBeNull();
    expect(config.disabledReason).toMatch(reason);
    expect(config.disabledReason).not.toContain(keys.privateKey);
  });
});
