import { MediaType } from '@/common/enums/media-type.enum';
import { ImageMapper } from '@/common/mappers/image.mapper';
import { episodeAiredFrom } from '@/modules/shared/episode-airing';
import { type ActiveRewatch } from '@/modules/user-media/domain/entities/rewatch.entity';
import { type UpNextCandidate } from '@/modules/user-media/domain/entities/up-next.entity';

export type UpNextRow = {
  media_item_id: string;
  title: string;
  slug: string;
  poster_path: string | null;
  episode_id: string;
  season_number: number;
  episode_number: number;
  air_date_ms: string | null;
  air_date_day_only: boolean | null;
  remaining_aired: number;
  next_air_date_ms: string | null;
  is_season_finale: boolean;
  last_watched_at_ms: string | null;
  rewatch: ActiveRewatch | null;
};

export function toUpNextCandidate(row: UpNextRow): UpNextCandidate {
  const airDate = fromEpochMs(row.air_date_ms);
  return {
    mediaSummary: {
      id: row.media_item_id,
      type: MediaType.SHOW,
      title: row.title,
      slug: row.slug,
      poster: ImageMapper.toPoster(row.poster_path),
    },
    episode: {
      id: row.episode_id,
      season: row.season_number,
      episode: row.episode_number,
      airDate,
      airedFrom: episodeAiredFrom({ airDate, airDateDayOnly: row.air_date_day_only }),
    },
    remainingAired: row.remaining_aired,
    nextAirDate: fromEpochMs(row.next_air_date_ms),
    isSeasonFinale: row.is_season_finale,
    lastWatchedAt: fromEpochMs(row.last_watched_at_ms),
    rewatch: row.rewatch,
  };
}

function fromEpochMs(epochMs: string | null): Date | null {
  return epochMs === null ? null : new Date(Number(epochMs));
}
