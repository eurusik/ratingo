import type { ReviewThreadLink } from '@/shared/config';
import type { ReplyTarget } from './reply-thread';

export interface ThreadFocus extends ReviewThreadLink {
  target: ReplyTarget | null;
}
