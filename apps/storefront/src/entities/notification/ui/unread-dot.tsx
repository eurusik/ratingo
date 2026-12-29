import { cn } from '@ratingo/web-core/lib';

interface UnreadDotProps {
  isRead: boolean;
  className?: string;
}

export function UnreadDot({ isRead, className }: UnreadDotProps) {
  return (
    <span aria-hidden className={cn('flex w-5 shrink-0 justify-center md:w-11', className)}>
      {isRead ? null : <span className="size-2 rounded-full bg-accent" />}
    </span>
  );
}
