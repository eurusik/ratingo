import type { NextConfig } from 'next';
import nextConfig from '../next.config';

jest.mock('@serwist/turbopack', () => ({ withSerwist: (config: NextConfig) => config }));

describe('page metadata for crawlers', () => {
  it.each(['Googlebot/2.1', 'Googlebot-Image/1.0', 'bingbot/2.0', 'Twitterbot/1.0'])(
    'comes in the head for %s',
    (userAgent) => {
      expect(userAgent).toMatch(nextConfig.htmlLimitedBots!);
    },
  );

  it('is streamed to people', () => {
    expect(
      'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1',
    ).not.toMatch(nextConfig.htmlLimitedBots!);
  });
});
