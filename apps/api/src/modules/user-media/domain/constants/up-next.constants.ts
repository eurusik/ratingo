import { MS_PER_DAY } from '@/common/constants';

import { USER_MEDIA_STATE } from '../entities/user-media-state.entity';

export const UP_NEXT_DEFAULT_LIMIT = 10;

export const UP_NEXT_MAX_LIMIT = 20;

export const UP_NEXT_NEW_EPISODE_WINDOW_MS = 7 * MS_PER_DAY;

export const UP_NEXT_STATES = [USER_MEDIA_STATE.WATCHING, USER_MEDIA_STATE.CAUGHT_UP] as const;
