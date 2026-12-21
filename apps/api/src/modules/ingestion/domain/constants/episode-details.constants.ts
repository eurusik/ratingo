import { SAME_AIRING_MAX_GAP_DAYS } from '@/modules/shared/contracts';

export const SPECIALS_SEASON_NUMBER = 0;
export const MAX_PAIRED_AIR_DATE_GAP_DAYS = SAME_AIRING_MAX_GAP_DAYS;
export const TMDB_AIR_DATE_SETTLE_DAYS = 2;
export const TRUSTED_TMDB_TAIL_EPISODES = 13;
export const EPISODE_DETAILS_CHECK_COOLDOWN_DAYS = 28;
export const TMDB_STILL_PATH_PREFIX = '/';
export const FILLED_ONCE_AIRED = ['runtime', 'stillPath', 'rating'] as const;

export type FilledOnceAiredField = (typeof FILLED_ONCE_AIRED)[number];
export const ENGLISH_EPISODE_NAME_RETRY_DAYS = 30;
export const TVMAZE_NAME_MATCH_YEAR_TOLERANCE = 1;
