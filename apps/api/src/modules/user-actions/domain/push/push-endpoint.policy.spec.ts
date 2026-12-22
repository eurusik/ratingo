import * as fc from 'fast-check';

import { isPushServiceEndpoint, isWebOrigin } from './push-endpoint.policy';

describe('push endpoint policy', () => {
  it.each([
    'https://fcm.googleapis.com/fcm/send/abc:def',
    'https://web.push.apple.com/QOe',
    'https://updates.push.services.mozilla.com/wpush/v2/gAAA',
    'https://wns2-par02p.notify.windows.com/w/?token=abc',
  ])('accepts %s', (endpoint) => {
    expect(isPushServiceEndpoint(endpoint)).toBe(true);
  });

  it.each([
    'http://fcm.googleapis.com/fcm/send/abc',
    'https://fcm.googleapis.com:8443/fcm/send/abc',
    'https://user:pass@fcm.googleapis.com/fcm/send/abc',
    'https://fcm.googleapis.com.evil.test/abc',
    'https://evilpush.apple.com.test/abc',
    'https://notify.windows.com.evil.test/abc',
    'https://localhost/abc',
    'https://attacker.example;.push.apple.com/x',
    'https://169.254.169.254;.push.apple.com/latest',
    "https://localhost'.notify.windows.com/a",
    'https://attacker.example%41.push.apple.com/x',
    'https://FCM.googleapis.com/fcm/send/abc',
    'https://fcm.googleapis.com\\@attacker.example/x',
    'not a url',
  ])('refuses %s', (endpoint) => {
    expect(isPushServiceEndpoint(endpoint)).toBe(false);
  });

  it('refuses every other host, so the server never posts to an address of the client’s choice', () => {
    fc.assert(
      fc.property(fc.domain(), fc.ipV4(), (domain, ip) => {
        expect(isPushServiceEndpoint(`https://${domain}/x`)).toBe(false);
        expect(isPushServiceEndpoint(`https://${ip}/x`)).toBe(false);
      }),
    );
  });

  it('takes only a bare web origin', () => {
    expect(isWebOrigin('https://ratingo.top')).toBe(true);
    expect(isWebOrigin('http://localhost:3003')).toBe(true);
    expect(isWebOrigin('https://ratingo.top/path')).toBe(false);
    expect(isWebOrigin('javascript:alert(1)')).toBe(false);
  });
});
