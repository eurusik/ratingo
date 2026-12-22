'use client';

import { Button } from '@heroui/react';
import { pluralize } from '@ratingo/web-core/lib';
import { interpolate, useTranslation } from '@/shared/i18n';
import type { LiveReply } from '@/widgets/media-reviews/model/thread/reply-thread';
import { ReviewAvatar } from '../review-avatar';

const AVATARS_SHOWN = 3;
const NAMES_SHOWN = 2;

function distinctAuthors(replies: readonly LiveReply[]) {
  return [...new Map(replies.map(({ author }) => [author.id, author])).values()];
}

interface MoreRepliesButtonProps {
  hidden: readonly LiveReply[];
  onPress: () => void;
}

export function MoreRepliesButton({ hidden, onPress }: MoreRepliesButtonProps) {
  const { dict, locale } = useTranslation();
  const copy = dict.reviews.replies;
  const authors = distinctAuthors(hidden);
  const names = authors
    .slice(0, NAMES_SHOWN)
    .map(({ username }) => username)
    .join(', ');
  const more = interpolate(pluralize(hidden.length, copy.more, locale), { count: hidden.length });
  const from = interpolate(authors.length > NAMES_SHOWN ? copy.fromMany : copy.from, { names });

  return (
    <Button
      variant="ghost"
      onPress={onPress}
      className="-ms-2.5 h-auto min-h-tap max-w-full justify-start gap-2 rounded-full px-2.5 text-start text-sm font-semibold text-accent"
    >
      <span aria-hidden className="flex shrink-0 -space-x-1.5">
        {authors.slice(0, AVATARS_SHOWN).map((author) => (
          <ReviewAvatar
            key={author.id}
            username={author.username}
            avatarUrl={author.avatarUrl}
            size="xs"
          />
        ))}
      </span>
      <span className="min-w-0 whitespace-normal wrap-anywhere">
        {more} {from}
      </span>
    </Button>
  );
}
