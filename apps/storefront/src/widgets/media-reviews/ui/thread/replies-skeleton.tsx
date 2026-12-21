import { Skeleton } from '@heroui/react';

const ROWS = [
  { isAnswer: false, name: 'w-32', text: 'w-11/12' },
  { isAnswer: true, name: 'w-24', text: 'w-3/4' },
  { isAnswer: false, name: 'w-28', text: 'w-5/6' },
];

export function RepliesSkeleton({ label }: { label: string }) {
  return (
    <div role="status" aria-label={label} className="flex flex-col gap-5.5">
      {ROWS.map(({ isAnswer, name, text }) => (
        <div key={name} className={`flex gap-2.5 ${isAnswer ? 'ps-10.5' : ''}`}>
          <Skeleton className={`shrink-0 rounded-full ${isAnswer ? 'size-7' : 'size-9'}`} />
          <div className="flex flex-1 flex-col gap-2 pt-1">
            <Skeleton className={`h-3.5 rounded-full ${name}`} />
            <Skeleton className={`h-4 rounded-full ${text}`} />
            <Skeleton className="h-7 w-24 rounded-full" />
          </div>
        </div>
      ))}
    </div>
  );
}
