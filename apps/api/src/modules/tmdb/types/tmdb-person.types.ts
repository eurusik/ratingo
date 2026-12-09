type TmdbPersonCreditMediaType = 'movie' | 'tv';

export interface TmdbPersonCreditBase {
  id: number;
  media_type: TmdbPersonCreditMediaType;
  credit_id?: string;
  adult?: boolean;
  genre_ids?: number[];
  poster_path?: string | null;
  popularity?: number;
  vote_count?: number;
  vote_average?: number;
  title?: string;
  original_title?: string;
  release_date?: string;
  name?: string;
  original_name?: string;
  first_air_date?: string;
}

export interface TmdbPersonCastCredit extends TmdbPersonCreditBase {
  character?: string;
  order?: number;
  episode_count?: number;
}

export interface TmdbPersonCrewCredit extends TmdbPersonCreditBase {
  department?: string;
  job?: string;
  episode_count?: number;
}

interface TmdbPersonCombinedCredits {
  cast?: TmdbPersonCastCredit[];
  crew?: TmdbPersonCrewCredit[];
}

export interface TmdbPersonTranslation {
  iso_639_1: string;
  iso_3166_1?: string;
  name?: string;
  english_name?: string;
  data?: { biography?: string | null };
}

export interface TmdbPersonExternalIds {
  imdb_id?: string | null;
  instagram_id?: string | null;
  twitter_id?: string | null;
  facebook_id?: string | null;
  wikidata_id?: string | null;
  tiktok_id?: string | null;
  youtube_id?: string | null;
}

export interface TmdbPersonResponse {
  id: number;
  name?: string | null;
  imdb_id?: string | null;
  also_known_as?: string[] | null;
  profile_path?: string | null;
  known_for_department?: string | null;
  biography?: string | null;
  birthday?: string | null;
  deathday?: string | null;
  place_of_birth?: string | null;
  gender?: number | null;
  popularity?: number | null;
  adult?: boolean | null;
  combined_credits?: TmdbPersonCombinedCredits | null;
  translations?: { translations?: TmdbPersonTranslation[] | null } | null;
  external_ids?: TmdbPersonExternalIds | null;
}
