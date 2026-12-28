import { USER_MEDIA_STATE, type UserMediaState } from '../entities/user-media-state.entity';

export function isWatchedMovie(entry: Pick<UserMediaState, 'state' | 'rating'>): boolean {
  return entry.state === USER_MEDIA_STATE.COMPLETED || entry.rating !== null;
}
