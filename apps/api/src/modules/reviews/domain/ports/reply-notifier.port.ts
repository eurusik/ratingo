export const REPLY_NOTIFIER_PORT = Symbol('REPLY_NOTIFIER_PORT');

export interface IReplyNotifierPort {
  replyCreated(replyId: string): Promise<void>;
}
