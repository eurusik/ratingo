import type { ReactNode } from 'react';
import { cn } from '@ratingo/web-core/lib';
import { HeadingCount } from '@/shared/ui';

interface DetailsSectionProps {
  id: string;
  title: string;
  count?: string;
  countNote?: ReactNode;
  trailing?: ReactNode;
  children: ReactNode;
}

export function DetailsSection({
  id,
  title,
  count,
  countNote,
  trailing,
  children,
}: DetailsSectionProps) {
  const heading = (
    <h2
      id={id}
      className={cn(
        'text-xl font-extrabold tracking-tight md:text-2xl',
        trailing && 'flex-1',
        countNote !== undefined && 'min-w-0 truncate',
      )}
    >
      {title}
      {count ? <HeadingCount>{count}</HeadingCount> : null}
      {countNote}
    </h2>
  );

  return (
    <section aria-labelledby={id} className="flex flex-col gap-2.5 md:gap-3">
      {trailing ? (
        <div className="flex min-h-tap items-center gap-3">
          {heading}
          {trailing}
        </div>
      ) : (
        heading
      )}
      {children}
    </section>
  );
}
