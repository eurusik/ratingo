import type { AuthIntentOf } from '@/shared/auth';
import type { ReplyTarget } from './reply-thread';

export function replyIntent(
  mediaItemId: string,
  reviewId: string,
  name: string,
  target: ReplyTarget | null,
): AuthIntentOf<'reply'> {
  return { kind: 'reply', title: name, mediaItemId, reviewId, target };
}
