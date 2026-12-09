import { MovieStatus } from '@/common/enums/movie-status.enum';
import { ShowStatus } from '@/common/enums/show-status.enum';

export const NEW_WORK_RECENT_RELEASE_DAYS = 30;

export const NEW_WORK_MIN_TV_ACTING_EPISODES = 2;

export const PRE_RELEASE_CATALOG_STATUSES: ReadonlySet<string> = new Set<string>([
  MovieStatus.RUMORED,
  MovieStatus.PLANNED,
  MovieStatus.IN_PRODUCTION,
  MovieStatus.POST_PRODUCTION,
  ShowStatus.PLANNED,
  ShowStatus.IN_PRODUCTION,
]);
