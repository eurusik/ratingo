export const SeasonLayout = {
  SHARED: 'shared',
  TVMAZE: 'tvmaze',
  TMDB: 'tmdb',
} as const;

export type SeasonLayoutType = (typeof SeasonLayout)[keyof typeof SeasonLayout];

export const FIRST_YEAR_NUMBERED_SEASON = 1900;
export const MIN_OWN_SEASON_PAIRED_SHARE = 0.5;
export const TOLERATED_MISSING_SHARE = 0.05;
export const TOLERATED_MISSING_EPISODES = 3;
