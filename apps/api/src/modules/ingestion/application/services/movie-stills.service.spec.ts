import { type GrayPicture } from '@/modules/ingestion/domain/picture-match';
import {
  cropped,
  drawScene,
  onPoster,
  withNoise,
  withTitle,
} from '@/modules/ingestion/domain/picture-match.testing';
import { type PictureToRead } from '@/modules/ingestion/domain/ports/picture-reader.port';

import { MovieStillsService } from './movie-stills.service';

const still = (path: string) => ({ path, width: 1920, height: 1080, episode: null });
const excluded = (path: string) => ({ ...still(path), excluded: true });

const FRAME = drawScene(11);
const BACKDROP_PROMO = drawScene(22);
const POSTER_PROMO = drawScene(33);

const PICTURES: Record<string, GrayPicture> = {
  '/frame.jpg': FRAME,
  '/frame-again.jpg': withNoise(FRAME, 5),
  '/backdrop-promo.jpg': BACKDROP_PROMO,
  '/poster-promo.jpg': POSTER_PROMO,
  '/titled.jpg': withTitle(cropped(BACKDROP_PROMO), 1),
  '/poster.jpg': onPoster(POSTER_PROMO),
};

function build(stills: string[], pictures: Record<string, GrayPicture> = PICTURES) {
  const getMoviePictures = jest.fn().mockResolvedValue({
    stills: stills.map(still),
    promoArt: { titledBackdrops: ['/titled.jpg'], posters: ['/poster.jpg'] },
  });
  const reader = {
    isAvailable: jest.fn().mockReturnValue(true),
    read: jest.fn(async ({ path }: PictureToRead) => pictures[path] ?? null),
  };
  const service = new MovieStillsService({ images: { getMoviePictures } } as never, reader);
  return { service, reader, getMoviePictures };
}

describe('MovieStillsService', () => {
  it('leaves out pictures that are on a backdrop with a title or on a poster', async () => {
    const { service } = build(['/backdrop-promo.jpg', '/frame.jpg', '/poster-promo.jpg']);

    await expect(service.fetch(550)).resolves.toEqual([
      excluded('/backdrop-promo.jpg'),
      still('/frame.jpg'),
      excluded('/poster-promo.jpg'),
    ]);
  });

  it('keeps the first of two copies', async () => {
    const { service } = build(['/frame.jpg', '/frame-again.jpg']);

    await expect(service.fetch(550)).resolves.toEqual([
      still('/frame.jpg'),
      excluded('/frame-again.jpg'),
    ]);
  });

  it('leaves out a picture that TMDB lists but no longer has', async () => {
    const { service } = build(['/gone.jpg', '/frame.jpg']);

    await expect(service.fetch(550)).resolves.toEqual([excluded('/gone.jpg'), still('/frame.jpg')]);
  });

  it('keeps every picture of a movie without posters and titled backdrops', async () => {
    const { service } = build(['/frame.jpg', '/poster-promo.jpg'], {
      '/frame.jpg': FRAME,
      '/poster-promo.jpg': POSTER_PROMO,
    });

    await expect(service.fetch(550)).resolves.toEqual([
      still('/frame.jpg'),
      still('/poster-promo.jpg'),
    ]);
  });

  it('downloads nothing for a movie without possible frames', async () => {
    const { service, reader } = build([]);

    await expect(service.fetch(550)).resolves.toEqual([]);

    expect(reader.read).not.toHaveBeenCalled();
  });

  it('fails when a picture does not load, so nobody takes promo art for frames', async () => {
    const { service, reader } = build(['/frame.jpg']);
    reader.read.mockRejectedValue(new Error('TMDB picture did not load'));

    await expect(service.fetch(550)).rejects.toThrow('TMDB picture did not load');
  });

  it('does not ask TMDB when pictures cannot be read here', async () => {
    const { service, reader, getMoviePictures } = build(['/frame.jpg']);
    reader.isAvailable.mockReturnValue(false);

    await expect(service.fetch(550)).resolves.toBeNull();

    expect(getMoviePictures).not.toHaveBeenCalled();
  });
});
