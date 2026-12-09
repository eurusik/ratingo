import { ImageMapper } from './image.mapper';

// Guard: ensure env var doesn't leak into tests and change expected URLs
beforeAll(() => {
  delete process.env.IMAGE_PROXY_BASE_URL;
});

describe('ImageMapper', () => {
  describe('toPoster', () => {
    it('should map poster path to ImageData with correct URLs', () => {
      const path = '/abc.jpg';
      const result = ImageMapper.toPoster(path);

      expect(result).not.toBeNull();
      expect(result?.thumb).toBe('https://image.tmdb.org/t/p/w154/abc.jpg');
      expect(result?.small).toBe('https://image.tmdb.org/t/p/w342/abc.jpg');
      expect(result?.medium).toBe('https://image.tmdb.org/t/p/w500/abc.jpg');
      expect(result?.large).toBe('https://image.tmdb.org/t/p/w780/abc.jpg');
      expect(result?.original).toBe('https://image.tmdb.org/t/p/original/abc.jpg');
    });

    it('should return null if path is null', () => {
      expect(ImageMapper.toPoster(null)).toBeNull();
    });
  });

  describe('toBackdrop', () => {
    it('should map backdrop path to ImageData with correct URLs', () => {
      const path = '/xyz.jpg';
      const result = ImageMapper.toBackdrop(path);

      expect(result).not.toBeNull();
      expect(result?.thumb).toBe('https://image.tmdb.org/t/p/w300/xyz.jpg');
      expect(result?.small).toBe('https://image.tmdb.org/t/p/w300/xyz.jpg');
      expect(result?.medium).toBe('https://image.tmdb.org/t/p/w780/xyz.jpg');
      expect(result?.large).toBe('https://image.tmdb.org/t/p/w1280/xyz.jpg');
      expect(result?.original).toBe('https://image.tmdb.org/t/p/original/xyz.jpg');
    });

    it('should return null if path is null', () => {
      expect(ImageMapper.toBackdrop(null)).toBeNull();
    });
  });

  describe('toProfile', () => {
    it('should map profile path to ImageData with TMDB profile sizes', () => {
      const result = ImageMapper.toProfile('/face.jpg');

      expect(result?.thumb).toBe('https://image.tmdb.org/t/p/w45/face.jpg');
      expect(result?.small).toBe('https://image.tmdb.org/t/p/w185/face.jpg');
      expect(result?.medium).toBe('https://image.tmdb.org/t/p/w185/face.jpg');
      expect(result?.large).toBe('https://image.tmdb.org/t/p/h632/face.jpg');
      expect(result?.original).toBe('https://image.tmdb.org/t/p/original/face.jpg');
    });

    it('should return null if path is null', () => {
      expect(ImageMapper.toProfile(null)).toBeNull();
    });
  });
});
