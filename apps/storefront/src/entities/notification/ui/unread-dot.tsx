import { cn } from '@ratingo/web-core/lib';

export function UnreadDot({ className }: { className?: string }) {
  return (
    <span aria-hidden className={cn('flex w-5 shrink-0 justify-center md:w-11', className)}>
      <span className="size-2 rounded-full bg-accent" />
    </span>
  );
}
