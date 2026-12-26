import { sitemapApi } from '@/shared/api';
import { respondWithSitemapFile, respondWithSitemapIndex } from './sitemap';

let mockIndexingEnabled = true;

jest.mock('next/cache', () => ({ cacheLife: jest.fn() }));

jest.mock('@/shared/config', () => ({
  ...jest.requireActual<object>('@/shared/config'),
  SITE_URL: 'https://ratingo.top',
  get IS_PRODUCTION_SITE() {
    return mockIndexingEnabled;
  },
}));

jest.mock('@/shared/api', () => ({
  configureStorefrontApi: jest.fn(),
  sitemapApi: { getMedia: jest.fn() },
}));

class FakeResponse {
  readonly status: number;
  readonly headers: Map<string, string>;

  constructor(
    private readonly body: string | null,
    init: { status?: number; headers: Record<string, string> },
  ) {
    this.status = init.status ?? 200;
    this.headers = new Map(Object.entries(init.headers));
  }

  async text(): Promise<string> {
    return this.body ?? '';
  }
}

Object.assign(globalThis, { Response: FakeResponse });

const FILES = ['pages.xml', 'movies.xml', 'shows.xml'];
const getMedia = jest.mocked(sitemapApi.getMedia);
const updatedAt = '2026-03-04T00:00:00.000Z';

async function locationsIn(response: Response): Promise<string[]> {
  return [...(await response.text()).matchAll(/<loc>(.*?)<\/loc>/g)].map(([, url]) => url);
}

describe('sitemap', () => {
  beforeEach(() => {
    mockIndexingEnabled = true;
    getMedia.mockReset();
    jest.spyOn(console, 'error').mockImplementation(() => undefined);
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('points the index at one file per kind of page', async () => {
    const response = respondWithSitemapIndex();

    expect(response.status).toBe(200);
    expect(response.headers.get('Content-Type')).toContain('application/xml');
    expect(await locationsIn(response)).toEqual(
      FILES.map((file) => `https://ratingo.top/sitemaps/${file}`),
    );
  });

  it('lists the home page, the calendar and each browse category without the API', async () => {
    const urls = await locationsIn(await respondWithSitemapFile('pages.xml'));

    expect(urls.slice(0, 2)).toEqual(['https://ratingo.top', 'https://ratingo.top/calendar']);
    expect(urls).toContain('https://ratingo.top/browse/shows-trending');
    expect(urls).not.toContain('https://ratingo.top/browse');
    expect(new Set(urls).size).toBe(urls.length);
    expect(getMedia).not.toHaveBeenCalled();
  });

  it.each([
    ['movies.xml', 'movies', 'https://ratingo.top/movies/dune-2021'],
    ['shows.xml', 'shows', 'https://ratingo.top/shows/dune-2021'],
  ])('lists the titles of %s', async (file, kind, url) => {
    getMedia.mockResolvedValue([{ slug: 'dune-2021', updatedAt }]);

    expect(await locationsIn(await respondWithSitemapFile(file))).toEqual([url]);
    expect(getMedia).toHaveBeenCalledWith(kind);
  });

  it('asks crawlers to come back when the API fails, instead of publishing an empty list', async () => {
    const failure = new Error('API down');
    getMedia.mockRejectedValue(failure);

    const response = await respondWithSitemapFile('movies.xml');

    expect(response.status).toBe(503);
    expect(response.headers.get('Retry-After')).toBe('600');
    expect(response.headers.get('Cache-Control')).toBe('no-store');
    expect(console.error).toHaveBeenCalledWith('Sitemap: failed to build movies', failure);
  });

  it('logs why a file could not be built when a slug is broken', async () => {
    getMedia.mockResolvedValue([{ slug: '\uD800', updatedAt }]);

    expect((await respondWithSitemapFile('shows.xml')).status).toBe(503);
    expect(console.error).toHaveBeenCalledWith(
      'Sitemap: failed to build shows',
      expect.any(URIError),
    );
  });

  it.each([
    [45_000, 0],
    [45_001, 1],
  ])('with %i titles in one file logs %i warnings about the limit', async (count, warnings) => {
    getMedia.mockResolvedValue(Array.from({ length: count }, () => ({ slug: 'dune', updatedAt })));

    expect((await respondWithSitemapFile('shows.xml')).status).toBe(200);
    expect(console.error).toHaveBeenCalledTimes(warnings);
  });

  it.each(['people.xml', 'movies', 'constructor'])('does not know the file %s', async (file) => {
    expect((await respondWithSitemapFile(file)).status).toBe(404);
  });

  it('hides every file and leaves the API alone when indexing is off', async () => {
    mockIndexingEnabled = false;

    const responses = [
      respondWithSitemapIndex(),
      ...(await Promise.all(FILES.map(respondWithSitemapFile))),
    ];

    expect(responses.map(({ status }) => status)).toEqual([404, 404, 404, 404]);
    expect(getMedia).not.toHaveBeenCalled();
  });
});
