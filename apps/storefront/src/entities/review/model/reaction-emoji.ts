import type { Reaction } from '@/shared/api';

export const REACTION_EMOJI = {
  heart: '❤️',
  laugh: '😂',
  wow: '😮',
  sad: '😢',
  fire: '🔥',
  think: '🤔',
} as const satisfies Record<Reaction, string>;
