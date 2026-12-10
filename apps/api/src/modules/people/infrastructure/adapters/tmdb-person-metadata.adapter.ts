import { Injectable } from '@nestjs/common';

import { TmdbApiException } from '@/common/exceptions/external-api.exception';
import { PersonSourceRateLimitedError } from '@/modules/people/domain/errors/person-source-rate-limited.error';
import { type IPersonMetadataPort } from '@/modules/people/domain/ports/person-metadata.port';
import { type NormalizedPerson, type PersonFetchMode } from '@/modules/shared/contracts';
import { TmdbAdapter } from '@/modules/tmdb/public';

@Injectable()
export class TmdbPersonMetadataAdapter implements IPersonMetadataPort {
  constructor(private readonly tmdb: TmdbAdapter) {}

  async fetchPerson(tmdbId: number, mode: PersonFetchMode): Promise<NormalizedPerson | null> {
    try {
      return await this.tmdb.getPerson(tmdbId, mode);
    } catch (error) {
      if (error instanceof TmdbApiException && error.isRateLimited()) {
        throw new PersonSourceRateLimitedError(error.retryAfterMs);
      }
      throw error;
    }
  }
}
