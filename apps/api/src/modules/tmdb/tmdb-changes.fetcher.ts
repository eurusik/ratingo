import { HttpStatus } from '@nestjs/common';

import { TmdbApiException } from '@/common/exceptions/external-api.exception';
import { type ResilientHttpClient } from '@/common/http/resilient-http.client';

import { type TmdbRequest } from './tmdb-person.fetcher';
import {
  type ChangedShowIdsPage,
  type SeasonChange,
  type TmdbChangedIdsResponse,
  type TmdbChangeItem,
  type TmdbChangesResponse,
} from './types/tmdb-api.types';

const TMDB_SEASON_CHANGE_KEY = 'season';

function toSeasonChange({ time, value }: TmdbChangeItem): SeasonChange[] {
  const seasonNumber = (value as { season_number?: unknown } | null | undefined)?.season_number;
  const changedAt = time ? new Date(time.replace(' UTC', 'Z')) : null;
  if (typeof seasonNumber !== 'number' || !changedAt || Number.isNaN(changedAt.getTime())) {
    return [];
  }
  return [{ seasonNumber, changedAt }];
}

export class TmdbChangesFetcher {
  constructor(
    private readonly httpClient: ResilientHttpClient,
    private readonly request: TmdbRequest,
  ) {}

  async getChangedShowIds(startDate: string, page: number): Promise<ChangedShowIdsPage> {
    const data = await this.request<TmdbChangedIdsResponse>(
      '/tv/changes',
      { start_date: startDate, page: page.toString() },
      { httpClient: this.httpClient, skipLanguage: true },
    );
    return {
      tmdbIds: (data.results ?? []).map((result) => result.id),
      totalPages: data.total_pages ?? 0,
    };
  }

  async getShowSeasonChanges(
    tmdbId: number,
    startDate: string,
    endDate: string,
  ): Promise<SeasonChange[]> {
    const data = await this.request<TmdbChangesResponse>(
      `/tv/${tmdbId}/changes`,
      { start_date: startDate, end_date: endDate },
      { httpClient: this.httpClient, skipLanguage: true },
    ).catch((error: unknown) => {
      if (error instanceof TmdbApiException && error.details?.statusCode === HttpStatus.NOT_FOUND) {
        return {} as TmdbChangesResponse;
      }
      throw error;
    });
    return (data.changes ?? [])
      .filter((change) => change.key === TMDB_SEASON_CHANGE_KEY)
      .flatMap((change) => change.items ?? [])
      .flatMap(toSeasonChange);
  }
}
