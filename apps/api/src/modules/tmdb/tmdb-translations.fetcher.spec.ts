import { HttpStatus } from '@nestjs/common';

import { MediaType } from '@/common/enums/media-type.enum';
import { TmdbApiException } from '@/common/exceptions/external-api.exception';

import { TmdbTranslationsFetcher } from './tmdb-translations.fetcher';

const httpClient = {} as never;

describe('TmdbTranslationsFetcher', () => {
  it('reads the show translations without a language and picks the English name', async () => {
    const request = jest.fn().mockResolvedValue({
      translations: [{ iso_639_1: 'en', iso_3166_1: 'US', data: { name: 'Squid Game' } }],
    });

    const title = await new TmdbTranslationsFetcher(httpClient, request).getEnglishTitle(
      93405,
      MediaType.SHOW,
    );

    expect(title).toBe('Squid Game');
    expect(request).toHaveBeenCalledWith(
      '/tv/93405/translations',
      {},
      { httpClient, skipLanguage: true },
    );
  });

  it('reads movie translations from the movie path', async () => {
    const request = jest.fn().mockResolvedValue({
      translations: [{ iso_639_1: 'en', iso_3166_1: 'US', data: { title: 'Your Name.' } }],
    });

    await expect(
      new TmdbTranslationsFetcher(httpClient, request).getEnglishTitle(372058, MediaType.MOVIE),
    ).resolves.toBe('Your Name.');
    expect(request.mock.calls[0][0]).toBe('/movie/372058/translations');
  });

  it('returns nothing for a title TMDB does not know', async () => {
    const request = jest
      .fn()
      .mockRejectedValue(new TmdbApiException('not found', HttpStatus.NOT_FOUND));

    await expect(
      new TmdbTranslationsFetcher(httpClient, request).getEnglishTitle(1, MediaType.SHOW),
    ).resolves.toBeNull();
  });

  it('rethrows other failures so the job can retry', async () => {
    const failure = new TmdbApiException('rate limited', HttpStatus.TOO_MANY_REQUESTS);
    const request = jest.fn().mockRejectedValue(failure);

    await expect(
      new TmdbTranslationsFetcher(httpClient, request).getEnglishTitle(1, MediaType.SHOW),
    ).rejects.toBe(failure);
  });
});
