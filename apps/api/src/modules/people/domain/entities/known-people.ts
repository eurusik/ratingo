import { type MediaType } from '@/common/enums/media-type.enum';

export interface KnownTitleMatch {
  personTmdbId: number;
  inCast: boolean;
  inCrew: boolean;
  mediaItemId: string;
  type: MediaType;
  slug: string;
  title: string;
  posterPath: string | null;
  activityAt: Date;
}

export interface KnownTitle {
  mediaItemId: string;
  type: MediaType;
  slug: string;
  title: string;
  posterPath: string;
}

export interface KnownPerson {
  personTmdbId: number;
  inCast: boolean;
  inCrew: boolean;
  titles: KnownTitle[];
}
