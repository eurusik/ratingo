import { TmdbApiException } from '@/common/exceptions/external-api.exception';
import { HttpError } from '@/common/http/resilient-http.client';
import { PersonSourceRateLimitedError } from '@/modules/people/domain/errors/person-source-rate-limited.error';
import { PERSON_FETCH_MODE } from '@/modules/shared/contracts';

import { TmdbPersonMetadataAdapter } from './tmdb-person-metadata.adapter';

describe('TmdbPersonMetadataAdapter', () => {
  it('fetches the person from TMDB in the requested mode', async () => {
    const tmdb = { getPerson: jest.fn().mockResolvedValue(null) };

    await expect(
      new TmdbPersonMetadataAdapter(tmdb as never).fetchPerson(287, PERSON_FETCH_MODE.INTERACTIVE),
    ).resolves.toBeNull();
    expect(tmdb.getPerson).toHaveBeenCalledWith(287, PERSON_FETCH_MODE.INTERACTIVE);
  });

  it('turns a TMDB 429 into a rate-limited error that carries the Retry-After', async () => {
    const limited = TmdbApiException.fromHttpError(
      new HttpError('Too Many Requests', 429, new Headers({ 'retry-after': '3' })),
    );
    const tmdb = { getPerson: jest.fn().mockRejectedValue(limited) };

    const fetching = new TmdbPersonMetadataAdapter(tmdb as never).fetchPerson(
      287,
      PERSON_FETCH_MODE.INTERACTIVE,
    );

    await expect(fetching).rejects.toBeInstanceOf(PersonSourceRateLimitedError);
    await expect(fetching).rejects.toMatchObject({ retryAfterMs: 3_000 });
  });

  it('lets other TMDB failures through as they are', async () => {
    const failure = new TmdbApiException('Bad Gateway', 502);
    const tmdb = { getPerson: jest.fn().mockRejectedValue(failure) };

    await expect(
      new TmdbPersonMetadataAdapter(tmdb as never).fetchPerson(287, PERSON_FETCH_MODE.BACKGROUND),
    ).rejects.toBe(failure);
  });
});
