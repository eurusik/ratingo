import { clientIpOf } from './client-ip';

const headersOf = (values: Record<string, string>) => new Headers(values);

describe('clientIpOf', () => {
  it('takes the address Cloudflare saw', () => {
    expect(clientIpOf(headersOf({ 'cf-connecting-ip': ' 35.209.221.99 ' }))).toBe('35.209.221.99');
  });

  it('ignores x-forwarded-for, whose first entry the client can write', () => {
    expect(clientIpOf(headersOf({ 'x-forwarded-for': '1.2.3.4, 35.209.221.99' }))).toBeNull();
  });

  it.each(['', '   ', 'x'.repeat(46)])('knows no address for %p', (value) => {
    expect(clientIpOf(headersOf({ 'cf-connecting-ip': value }))).toBeNull();
  });
});
