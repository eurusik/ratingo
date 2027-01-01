import { HttpStatus } from '@nestjs/common';

import { MediaType } from '@/common/enums/media-type.enum';
import { TmdbApiException } from '@/common/exceptions/external-api.exception';

import { TmdbImagesFetcher } from './tmdb-images.fetcher';

const image = (file_path: string, iso_639_1: string | null) => ({
  file_path,
  iso_639_1,
  width: 2000,
  height: 3000,
  vote_average: 5.3,
});

describe('TmdbImagesFetcher', () => {
  it('asks for pictures of every language', async () => {
    const request = jest.fn().mockResolvedValue({
      posters: [image('/uk.jpg', 'uk'), image('/plain.jpg', null), image('/xx.jpg', 'xx')],
      backdrops: [],
    });

    const images = await new TmdbImagesFetcher(request).getImages(93405, MediaType.SHOW);

    expect(request).toHaveBeenCalledWith(
      '/tv/93405/images',
      {},
      expect.objectContaining({ skipLanguage: true }),
    );
    expect(images.posters).toEqual([
      { path: '/uk.jpg', language: 'uk', width: 2000, height: 3000, voteAverage: 5.3 },
      expect.objectContaining({ path: '/plain.jpg', language: null }),
      expect.objectContaining({ path: '/xx.jpg', language: null }),
    ]);
    expect(images.backdrops).toEqual([]);
  });

  it('asks only for pictures without text when it needs stills', async () => {
    const request = jest.fn().mockResolvedValue({
      backdrops: [image('/still.jpg', null), image('/with-title.jpg', 'en')],
    });

    const stills = await new TmdbImagesFetcher(request).getStills(550, MediaType.MOVIE);

    expect(request).toHaveBeenCalledWith(
      '/movie/550/images',
      { include_image_language: 'null' },
      expect.objectContaining({ skipLanguage: true }),
    );
    expect(stills).toEqual([{ path: '/still.jpg', width: 2000, height: 3000 }]);
  });

  it('counts the outdated Moldavian code as Romanian', async () => {
    const request = jest.fn().mockResolvedValue({
      posters: [image('/ro.jpg', 'ro'), image('/mo.jpg', 'mo')],
      backdrops: [],
    });

    const { posters } = await new TmdbImagesFetcher(request).getImages(1, MediaType.MOVIE);

    expect(posters.map(({ language }) => language)).toEqual(['ro', 'ro']);
  });

  it.each([null, {}])('treats the answer %p as no pictures', async (answer) => {
    const request = jest.fn().mockResolvedValue(answer);

    await expect(new TmdbImagesFetcher(request).getImages(1, MediaType.MOVIE)).resolves.toEqual({
      posters: [],
      backdrops: [],
    });
    expect(request.mock.calls[0][0]).toBe('/movie/1/images');
  });

  it('has no pictures for a title TMDB does not know', async () => {
    const request = jest
      .fn()
      .mockRejectedValue(new TmdbApiException('not found', HttpStatus.NOT_FOUND));

    await expect(new TmdbImagesFetcher(request).getImages(1, MediaType.SHOW)).resolves.toEqual({
      posters: [],
      backdrops: [],
    });
  });

  it('has no stills for a title TMDB does not know', async () => {
    const request = jest
      .fn()
      .mockRejectedValue(new TmdbApiException('not found', HttpStatus.NOT_FOUND));

    await expect(new TmdbImagesFetcher(request).getStills(1, MediaType.MOVIE)).resolves.toEqual([]);
  });

  it.each([null, {}])('does not take the answer %p for a title without stills', async (answer) => {
    const request = jest.fn().mockResolvedValue(answer);

    await expect(new TmdbImagesFetcher(request).getStills(1, MediaType.MOVIE)).rejects.toThrow(
      TmdbApiException,
    );
  });

  it('does not hide other failures', async () => {
    const failure = new TmdbApiException('rate limited', HttpStatus.TOO_MANY_REQUESTS);

    await expect(
      new TmdbImagesFetcher(jest.fn().mockRejectedValue(failure)).getImages(1, MediaType.SHOW),
    ).rejects.toBe(failure);
  });
});
