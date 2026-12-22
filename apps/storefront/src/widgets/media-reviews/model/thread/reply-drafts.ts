export interface ReplyText {
  content: string;
  hasSpoiler: boolean;
}

export interface ReplyDrafts {
  read(key: string): ReplyText;
  save(key: string, text: ReplyText): void;
}

export const EMPTY_REPLY: ReplyText = { content: '', hasSpoiler: false };

export function createReplyDrafts(): ReplyDrafts {
  const drafts = new Map<string, ReplyText>();
  return {
    read: (key) => drafts.get(key) ?? EMPTY_REPLY,
    save: (key, text) => {
      if (text.content) drafts.set(key, text);
      else drafts.delete(key);
    },
  };
}
