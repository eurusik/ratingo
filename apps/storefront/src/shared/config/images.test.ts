export {};

const ORIGINAL_ENV = process.env;

const TVMAZE_STILL = 'https://static.tvmaze.com/uploads/images/original_untouched/614/1535845.jpg';

function loadImages(proxyOrigin?: string): typeof import('./images') {
  process.env = {
    ...ORIGINAL_ENV,
    NEXT_PUBLIC_API_URL: 'https://api.ratingo.top',
    NEXT_PUBLIC_IMAGE_PROXY_ORIGIN: proxyOrigin,
  };
  let images: typeof import('./images') | undefined;
  jest.isolateModules(() => {
    images = jest.requireActual<typeof import('./images')>('./images');
  });
  return images as typeof import('./images');
}

describe('media image urls', () => {
  afterEach(() => {
    process.env = ORIGINAL_ENV;
  });

  it.each([TVMAZE_STILL, TVMAZE_STILL.replace('https://', 'http://')])(
    'routes the TVMaze image %s through the image proxy',
    (stillPath) => {
      const images = loadImages('https://img.ratingo.top/');

      expect(images.tmdbStillUrl(stillPath)).toBe(
        'https://img.ratingo.top/tvmaze/original_untouched/614/1535845.jpg',
      );
      expect(images.tmdbPosterUrl(stillPath, 'w342')).toBe(
        'https://img.ratingo.top/tvmaze/original_untouched/614/1535845.jpg',
      );
    },
  );

  it('routes TMDB paths through the image proxy', () => {
    const images = loadImages('https://img.ratingo.top');

    expect(images.tmdbStillUrl('/still.jpg')).toBe('https://img.ratingo.top/tmdb/w300/still.jpg');
    expect(images.tmdbPosterUrl('/poster.jpg', 'w154')).toBe(
      'https://img.ratingo.top/tmdb/w154/poster.jpg',
    );
  });

  it('keeps TVMaze and TMDB origins when no proxy is configured', () => {
    const images = loadImages(undefined);

    expect(images.tmdbStillUrl(TVMAZE_STILL)).toBe(TVMAZE_STILL);
    expect(images.tmdbStillUrl('/still.jpg')).toBe('https://image.tmdb.org/t/p/w300/still.jpg');
  });

  it('leaves other absolute urls untouched', () => {
    const images = loadImages('https://img.ratingo.top');
    const other = 'https://cdn.example.com/poster.jpg';

    expect(images.tmdbPosterUrl(other, 'w342')).toBe(other);
  });

  it('offers the proxied TMDB poster in the requested widths', () => {
    const images = loadImages('https://img.ratingo.top');

    expect(
      images.tmdbSrcSet('https://img.ratingo.top/tmdb/w342/poster.jpg', ['w154', 'w185']),
    ).toBe(
      'https://img.ratingo.top/tmdb/w154/poster.jpg 154w, https://img.ratingo.top/tmdb/w185/poster.jpg 185w',
    );
  });

  it('offers direct TMDB posters in the requested widths', () => {
    const images = loadImages(undefined);

    expect(images.tmdbSrcSet('https://image.tmdb.org/t/p/original/poster.jpg', ['w92'])).toBe(
      'https://image.tmdb.org/t/p/w92/poster.jpg 92w',
    );
  });

  it('offers no widths for posters TMDB does not resize', () => {
    const images = loadImages('https://img.ratingo.top');

    expect(images.tmdbSrcSet(TVMAZE_STILL, ['w154'])).toBeUndefined();
  });

  it('offers no widths without a poster', () => {
    const images = loadImages('https://img.ratingo.top');

    expect(images.tmdbSrcSet(undefined, ['w154'])).toBeUndefined();
  });

  it.each([
    ['https://image.tmdb.org/t/p/w500/poster.jpg', '/poster.jpg'],
    ['https://img.ratingo.top/tmdb/original/poster.jpg', '/poster.jpg'],
    [TVMAZE_STILL, undefined],
    [undefined, undefined],
    [null, undefined],
  ])('finds the TMDB path in %s', (url, path) => {
    expect(loadImages(undefined).tmdbPathOf(url)).toBe(path);
  });

  it.each([
    'https://img.ratingo.top/tmdb/SIZE/backdrop.jpg',
    'https://image.tmdb.org/t/p/SIZE/backdrop.jpg',
    'https://api.ratingo.top/api/media-images/SIZE/backdrop.jpg',
    '/api/media-images/SIZE/backdrop.jpg',
  ])('finds the wide file of %s', (template) => {
    const large = template.replace('SIZE', 'w1280');

    expect(loadImages(undefined).wideBackdropUrl(large)).toBe(template.replace('SIZE', 'w1920'));
  });

  describe('pictures that moderators uploaded', () => {
    const FILE = `p${'0a'.repeat(16)}.jpg`;
    const OWN = 'https://api.ratingo.top/api/media-images';

    it('come from our API, past the image proxy', () => {
      const images = loadImages('https://img.ratingo.top');

      expect(images.tmdbPosterUrl(`/own/${FILE}`, 'w342')).toBe(`${OWN}/w342/${FILE}`);
      expect(images.tmdbImageUrl(`/own/${FILE}`, 'w1280')).toBe(`${OWN}/w1280/${FILE}`);
    });

    it.each([OWN, '/api/media-images'])('are offered in the requested widths from %s', (base) => {
      const images = loadImages(undefined);

      expect(images.tmdbSrcSet(`${base}/original/${FILE}`, ['w92', 'w154'])).toBe(
        `${base}/w92/${FILE} 92w, ${base}/w154/${FILE} 154w`,
      );
      expect(images.launchPosterUrl(`${base}/w500/${FILE}`)).toBe(`${base}/w780/${FILE}`);
    });

    it('are known by the same path the API stores', () => {
      expect(loadImages(undefined).tmdbPathOf(`/api/media-images/w500/${FILE}`)).toBe(
        `/own/${FILE}`,
      );
    });
  });

  it('exposes the image host origin for preconnecting', () => {
    expect(loadImages('https://img.ratingo.top/').IMAGE_HOST_ORIGIN).toBe(
      'https://img.ratingo.top',
    );
    expect(loadImages(undefined).IMAGE_HOST_ORIGIN).toBe('https://image.tmdb.org');
  });
});
