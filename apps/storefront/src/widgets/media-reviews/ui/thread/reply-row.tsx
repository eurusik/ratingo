import type { ReactNode, Ref } from 'react';
import { cn } from '@ratingo/web-core/lib';
import { ReviewAvatar } from '../review-avatar';

interface ReplyRowProps {
  ref?: Ref<HTMLDivElement>;
  author: { username: string; avatarUrl?: string | null };
  isAnswer: boolean;
  meta: ReactNode;
  className?: string;
  children: ReactNode;
}

export function ReplyRow({ ref, author, isAnswer, meta, className, children }: ReplyRowProps) {
  return (
    <div ref={ref} tabIndex={-1} className={cn('group/reply flex gap-2.5 outline-none', className)}>
      <ReviewAvatar
        username={author.username}
        avatarUrl={author.avatarUrl}
        size={isAnswer ? 'sm' : 'md'}
      />
      <div className="@container flex min-w-0 flex-1 flex-col gap-1">
        <p className="flex min-w-0 items-center gap-2 text-[13px] leading-5">
          <b className="min-w-0 truncate text-[15px] font-bold">{author.username}</b>
          {meta}
        </p>
        {children}
      </div>
    </div>
  );
}
