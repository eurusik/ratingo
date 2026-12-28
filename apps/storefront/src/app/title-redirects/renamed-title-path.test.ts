import { resolveTitleSlug } from '@/shared/api';
import { renamedTitlePath } from './renamed-title-path';

jest.mock('@/shared/api', () => ({
  configureStorefrontApi: jest.fn(),
  resolveTitleSlug: jest.fn(),
}));

const GOOGLEBOT =
  'Mozilla/5.0 (Linux; Android 6.0.1; Nexus 5X Build/MMB29P) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Mobile Safari/537.36 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)';
const IPHONE =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1';
const resolve = jest.mocked(resolveTitleSlug);

const askAsGoogle = (pathname: string) => renamedTitlePath({ pathname, userAgent: GOOGLEBOT });

describe('renamedTitlePath', () => {
  beforeEach(() => resolve.mockReset());
  afterEach(() => jest.restoreAllMocks());

  it.each([
    ['/movies/les-gendarmes', 'movie', '/movies/politseyska-akademiya-1472287'],
    ['/shows/les-gendarmes', 'show', '/shows/politseyska-akademiya-1472287'],
  ] as const)('leads a crawler from the old address %s', async (pathname, kind, target) => {
    resolve.mockResolvedValue({ status: 'ready', slug: 'politseyska-akademiya-1472287' });

    await expect(askAsGoogle(pathname)).resolves.toBe(target);
    expect(resolve).toHaveBeenCalledWith(kind, 'les-gendarmes');
  });

  it('leaves the current address alone', async () => {
    resolve.mockResolvedValue({ status: 'ready', slug: 'pochatok' });

    await expect(askAsGoogle('/movies/pochatok')).resolves.toBeNull();
  });

  it('recognizes the current address when it arrives percent-encoded', async () => {
    resolve.mockResolvedValue({ status: 'ready', slug: 'початок' });

    await expect(askAsGoogle(`/movies/${encodeURIComponent('початок')}`)).resolves.toBeNull();
  });

  it('leaves a title that is still importing to its page', async () => {
    resolve.mockResolvedValue({ status: 'pending', slug: 'novyy', tmdbId: 1, title: 'Новий' });

    await expect(askAsGoogle('/movies/tmdb-1')).resolves.toBeNull();
  });

  it('leaves an unknown title to the not-found page', async () => {
    resolve.mockResolvedValue(null);

    await expect(askAsGoogle('/shows/nothing-here')).resolves.toBeNull();
  });

  it('opens the page and logs the reason when the lookup fails', async () => {
    const failure = new Error('API is down');
    const log = jest.spyOn(console, 'error').mockImplementation(() => {});
    resolve.mockRejectedValue(failure);

    await expect(askAsGoogle('/movies/les-gendarmes')).resolves.toBeNull();
    expect(log).toHaveBeenCalledWith(expect.stringContaining('movie les-gendarmes'), failure);
  });

  it.each(['/people/287-brad-pitt', '/movies/dune/cast', '/movies/%E0%A4%A', '/movies/'])(
    'does not look up %s',
    async (pathname) => {
      await expect(askAsGoogle(pathname)).resolves.toBeNull();
      expect(resolve).not.toHaveBeenCalled();
    },
  );

  it('does not make people wait for a lookup', async () => {
    await expect(
      renamedTitlePath({ pathname: '/movies/les-gendarmes', userAgent: IPHONE }),
    ).resolves.toBeNull();
    expect(resolve).not.toHaveBeenCalled();
  });
});
