import { readStoredDraft, storeDraft } from '@/widgets/media-reviews/lib/stored-draft';

export interface ReplyText {
  content: string;
  hasSpoiler: boolean;
}

export interface ReplyDrafts {
  read(key: string): ReplyText;
  save(key: string, text: ReplyText): void;
}

export const EMPTY_REPLY: ReplyText = { content: '', hasSpoiler: false };

const storageKey = (key: string) => `reply:${key}`;

export function createReplyDrafts(): ReplyDrafts {
  const drafts = new Map<string, ReplyText>();
  return {
    read: (key) =>
      drafts.get(key) ?? { ...EMPTY_REPLY, ...readStoredDraft<ReplyText>(storageKey(key)) },
    save: (key, text) => {
      if (text.content) drafts.set(key, text);
      else drafts.delete(key);
      storeDraft(storageKey(key), text.content ? text : null);
    },
  };
}
