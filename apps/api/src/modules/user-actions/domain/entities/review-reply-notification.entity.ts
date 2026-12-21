export interface ReplyNotificationContext {
  replyId: string;
  reviewId: string;
  mediaItemId: string;
  actorId: string;
  repliedAt: Date;
  reviewAuthorId: string;
  answeredAuthorId: string | null;
  mutedUserIds: string[];
  optedOutUserIds: string[];
}

export interface ReplyPosition {
  repliedAt: Date;
  replyId: string;
}
