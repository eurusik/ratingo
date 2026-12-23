export interface ReactionNotificationContext {
  reviewId: string;
  replyId: string | null;
  mediaItemId: string;
  ownerId: string;
  threadMuted: boolean;
  optedOut: boolean;
}
