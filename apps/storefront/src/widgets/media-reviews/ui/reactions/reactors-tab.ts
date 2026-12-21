import type { Reaction } from '@/shared/api';

export const EVERY_REACTION = 'all';

export type ReactorsTab = Reaction | typeof EVERY_REACTION;
