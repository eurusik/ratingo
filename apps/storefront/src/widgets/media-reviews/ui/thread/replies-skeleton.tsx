import { Skeleton } from '@heroui/react';
import { cn } from '@ratingo/web-core/lib';

const ROWS = [
  { isAnswer: false, name: 'w-32', text: 'w-11/12' },
  { isAnswer: true, name: 'w-24', text: 'w-3/4' },
  { isAnswer: false, name: 'w-28', text: 'w-5/6' },
];
const ELBOW =
  "relative before:absolute before:start-[17px] before:-top-10 before:h-13.5 before:w-[21px] before:rounded-es-xl before:border-s-2 before:border-b-2 before:border-default before:content-['']";

interface RepliesSkeletonProps {
  label: string;
  repliesCount: number;
}

export function RepliesSkeleton({ label, repliesCount }: RepliesSkeletonProps) {
  return (
    <div role="status" aria-label={label} className="flex flex-col gap-5.5">
      {ROWS.slice(0, repliesCount).map(({ isAnswer, name, text }) => (
        <div key={name} className={cn('flex gap-2.5', isAnswer && ['ps-10.5', ELBOW])}>
          <Skeleton className={cn('shrink-0 rounded-full', isAnswer ? 'size-7' : 'size-9')} />
          <div className="flex min-w-0 flex-1 flex-col gap-1">
            <div className="flex h-5 items-center">
              <Skeleton className={cn('h-3.5 rounded-full', name)} />
            </div>
            <div className="flex h-11.25 flex-col justify-evenly md:h-5.5">
              <Skeleton className={cn('h-3.5 rounded-full', text)} />
              <Skeleton className="h-3.5 w-2/5 rounded-full md:hidden" />
            </div>
            <div className="flex h-9 items-center">
              <Skeleton className="h-3.5 w-20 rounded-full" />
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}
