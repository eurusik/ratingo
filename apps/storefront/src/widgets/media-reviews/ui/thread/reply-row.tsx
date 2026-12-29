import type { ReactNode, Ref } from 'react';
import { cn } from '@ratingo/web-core/lib';
import { UserCardTrigger, type UserCardOwner } from '@/entities/user';
import { ReviewAvatar } from '../review-avatar';
import { useReviewsActions } from '../reviews-context';

interface ReplyRowProps {
  ref?: Ref<HTMLDivElement>;
  author: UserCardOwner & { avatarUrl?: string | null };
  isAnswer: boolean;
  meta: ReactNode;
  className?: string;
  children: ReactNode;
}

export function ReplyRow({ ref, author, isAnswer, meta, className, children }: ReplyRowProps) {
  const { mediaItemId } = useReviewsActions().media;

  return (
    <div
      ref={ref}
      tabIndex={-1}
      className={cn(
        'group/reply flex gap-2.5 rounded-xl outline-none focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-focus',
        className,
      )}
    >
      <UserCardTrigger
        person={author}
        mediaItemId={mediaItemId}
        isDecorative
        className="relative shrink-0 self-start rounded-full after:absolute after:-inset-1.5 after:content-['']"
      >
        <ReviewAvatar
          username={author.username}
          avatarUrl={author.avatarUrl}
          size={isAnswer ? 'sm' : 'md'}
        />
      </UserCardTrigger>
      <div className="@container flex min-w-0 flex-1 flex-col gap-1">
        <div className="flex min-w-0 items-center gap-2 text-[13px] leading-5">
          <UserCardTrigger
            person={author}
            mediaItemId={mediaItemId}
            className="min-w-0 truncate rounded text-[15px] font-bold hover:underline hover:underline-offset-3"
          >
            {author.username}
          </UserCardTrigger>
          {meta}
        </div>
        {children}
      </div>
    </div>
  );
}
