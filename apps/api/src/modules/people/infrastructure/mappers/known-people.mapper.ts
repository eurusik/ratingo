import { type MediaType } from '@/common/enums/media-type.enum';
import { type KnownTitleMatch } from '@/modules/people/domain/entities/known-people';

export type KnownTitleMatchRow = {
  person_tmdb_id: number;
  in_cast: boolean;
  in_crew: boolean;
  media_item_id: string;
  type: MediaType;
  slug: string;
  title: string;
  poster_path: string | null;
  activity_at: string;
};

export function toKnownTitleMatch(row: KnownTitleMatchRow): KnownTitleMatch {
  return {
    personTmdbId: row.person_tmdb_id,
    inCast: row.in_cast,
    inCrew: row.in_crew,
    mediaItemId: row.media_item_id,
    type: row.type,
    slug: row.slug,
    title: row.title,
    posterPath: row.poster_path,
    activityAt: new Date(row.activity_at),
  };
}
