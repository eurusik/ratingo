import { Injectable } from '@nestjs/common';

import { type IPersonMetadataPort } from '@/modules/people/domain/ports/person-metadata.port';
import { type NormalizedPerson, type PersonFetchMode } from '@/modules/shared/contracts';
import { TmdbAdapter } from '@/modules/tmdb/public';

@Injectable()
export class TmdbPersonMetadataAdapter implements IPersonMetadataPort {
  constructor(private readonly tmdb: TmdbAdapter) {}

  fetchPerson(tmdbId: number, mode: PersonFetchMode): Promise<NormalizedPerson | null> {
    return this.tmdb.getPerson(tmdbId, mode);
  }
}
