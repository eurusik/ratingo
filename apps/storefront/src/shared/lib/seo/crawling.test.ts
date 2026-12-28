import { buildRobots } from './crawling';

const SITE_URL = 'https://ratingo.top';

describe('buildRobots', () => {
  it('allows indexing and exposes the sitemap on the production site', () => {
    const result = buildRobots(SITE_URL, true);

    expect(result.rules).toEqual([expect.objectContaining({ userAgent: '*', allow: '/' })]);
    expect(result.sitemap).toBe('https://ratingo.top/sitemap.xml');
  });

  it('keeps private and service-worker paths out of the index', () => {
    const [rule] = [buildRobots(SITE_URL, true).rules].flat();

    expect(rule?.disallow).toEqual(
      expect.arrayContaining(['/auth', '/my', '/moderation', '/~offline', '/serwist']),
    );
  });

  it('lets crawlers reach the public calendar', () => {
    const [rule] = [buildRobots(SITE_URL, true).rules].flat();

    expect(rule?.disallow).not.toContain('/calendar');
  });

  it('blocks all crawling anywhere else', () => {
    const result = buildRobots(SITE_URL, false);

    expect(result.rules).toEqual([{ userAgent: '*', disallow: '/' }]);
    expect(result.sitemap).toBeUndefined();
  });
});
