import { ImageMapper } from './image.mapper';

// Guard: ensure env var doesn't leak into tests and change expected URLs
beforeAll(() => {
  delete process.env.IMAGE_PROXY_BASE_URL;
  delete process.env.OWN_IMAGE_BASE_URL;
});

describe('ImageMapper', () => {
  describe('toPoster', () => {
    it('should map poster path to ImageData with correct URLs', () => {
      const path = '/abc.jpg';
      const result = ImageMapper.toPoster(path);

      expect(result.thumb).toBe('https://image.tmdb.org/t/p/w154/abc.jpg');
      expect(result.small).toBe('https://image.tmdb.org/t/p/w342/abc.jpg');
      expect(result.medium).toBe('https://image.tmdb.org/t/p/w500/abc.jpg');
      expect(result.large).toBe('https://image.tmdb.org/t/p/w780/abc.jpg');
      expect(result.original).toBe('https://image.tmdb.org/t/p/original/abc.jpg');
    });

    it('should return null if path is null', () => {
      expect(ImageMapper.toPoster(null)).toBeNull();
    });
  });

  describe('toProfile', () => {
    it('should map profile path to the profile sizes TMDB serves', () => {
      const result = ImageMapper.toProfile('/face.jpg');

      expect(result?.thumb).toBe('https://image.tmdb.org/t/p/w45/face.jpg');
      expect(result?.small).toBe('https://image.tmdb.org/t/p/w185/face.jpg');
      expect(result?.large).toBe('https://image.tmdb.org/t/p/h632/face.jpg');
      expect(result?.original).toBe('https://image.tmdb.org/t/p/original/face.jpg');
    });

    it('should return null if path is null', () => {
      expect(ImageMapper.toProfile(null)).toBeNull();
    });
  });

  describe('toBackdrop', () => {
    it('should map backdrop path to ImageData with correct URLs', () => {
      const path = '/xyz.jpg';
      const result = ImageMapper.toBackdrop(path);

      expect(result.thumb).toBe('https://image.tmdb.org/t/p/w300/xyz.jpg');
      expect(result.small).toBe('https://image.tmdb.org/t/p/w300/xyz.jpg');
      expect(result.medium).toBe('https://image.tmdb.org/t/p/w780/xyz.jpg');
      expect(result.large).toBe('https://image.tmdb.org/t/p/w1280/xyz.jpg');
      expect(result.original).toBe('https://image.tmdb.org/t/p/original/xyz.jpg');
    });

    it('should return null if path is null', () => {
      expect(ImageMapper.toBackdrop(null)).toBeNull();
    });
  });

  describe('pictures from our own store', () => {
    const FILE = `p${'0a'.repeat(16)}.jpg`;

    function loadMapper(baseUrl?: string): typeof ImageMapper {
      const before = process.env.OWN_IMAGE_BASE_URL;
      if (baseUrl) process.env.OWN_IMAGE_BASE_URL = baseUrl;
      let loaded: typeof ImageMapper | undefined;
      jest.isolateModules(() => {
        loaded = jest.requireActual<typeof import('./image.mapper')>('./image.mapper').ImageMapper;
      });
      if (before === undefined) delete process.env.OWN_IMAGE_BASE_URL;
      return loaded as typeof ImageMapper;
    }

    it('points to our route on the same host', () => {
      expect(loadMapper().toPoster(`/own/${FILE}`)).toEqual({
        thumb: `/api/media-images/w154/${FILE}`,
        small: `/api/media-images/w342/${FILE}`,
        medium: `/api/media-images/w500/${FILE}`,
        large: `/api/media-images/w780/${FILE}`,
        original: `/api/media-images/original/${FILE}`,
      });
    });

    it('uses the configured address', () => {
      const mapper = loadMapper('https://ratingo.top/api/media-images');
      expect(mapper.toBackdrop(`/own/${FILE}`).large).toBe(
        `https://ratingo.top/api/media-images/w1280/${FILE}`,
      );
      expect(mapper.toBackdrop('/xyz.jpg').large).toBe('https://image.tmdb.org/t/p/w1280/xyz.jpg');
    });
  });
});
