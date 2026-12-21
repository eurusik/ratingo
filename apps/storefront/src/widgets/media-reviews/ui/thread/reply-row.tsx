import type { ReactNode, Ref } from 'react';
import { cn } from '@ratingo/web-core/lib';
import { PersonTrigger, type Person } from '../person-card/person-trigger';
import { ReviewAvatar } from '../review-avatar';

interface ReplyRowProps {
  ref?: Ref<HTMLDivElement>;
  author: Person & { avatarUrl?: string | null };
  isAnswer: boolean;
  meta: ReactNode;
  className?: string;
  children: ReactNode;
}

export function ReplyRow({ ref, author, isAnswer, meta, className, children }: ReplyRowProps) {
  return (
    <div ref={ref} tabIndex={-1} className={cn('group/reply flex gap-2.5 outline-none', className)}>
      <PersonTrigger person={author} isDecorative className="shrink-0 self-start rounded-full">
        <ReviewAvatar
          username={author.username}
          avatarUrl={author.avatarUrl}
          size={isAnswer ? 'sm' : 'md'}
        />
      </PersonTrigger>
      <div className="@container flex min-w-0 flex-1 flex-col gap-1">
        <div className="flex min-w-0 items-center gap-2 text-[13px] leading-5">
          <PersonTrigger
            person={author}
            className="min-w-0 truncate rounded text-[15px] font-bold hover:underline hover:underline-offset-3"
          >
            {author.username}
          </PersonTrigger>
          {meta}
        </div>
        {children}
      </div>
    </div>
  );
}
