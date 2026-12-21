import { Skeleton } from '@heroui/react';

const NAME_WIDTHS = ['w-28', 'w-20', 'w-32', 'w-24', 'w-26', 'w-18'];

interface ReactorsSkeletonProps {
  label: string;
  rows: number;
}

export function ReactorsSkeleton({ label, rows }: ReactorsSkeletonProps) {
  return (
    <div role="status" aria-label={label} className="flex flex-col">
      {NAME_WIDTHS.slice(0, rows).map((width) => (
        <div key={width} className="flex min-h-tap items-center gap-2.5">
          <Skeleton className="size-7 shrink-0 rounded-full" />
          <Skeleton className={`h-3.5 rounded-full ${width}`} />
          <Skeleton className="ms-auto size-4 rounded-full" />
        </div>
      ))}
    </div>
  );
}
