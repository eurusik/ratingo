import type { ReactNode } from 'react';
import { HeadingCount } from '@/shared/ui';

interface DetailsSectionProps {
  id: string;
  title: string;
  count?: string;
  trailing?: ReactNode;
  children: ReactNode;
}

export function DetailsSection({ id, title, count, trailing, children }: DetailsSectionProps) {
  const heading = (
    <h2 id={id} className="flex-1 text-xl font-extrabold tracking-tight md:text-2xl">
      {title}
      {count ? <HeadingCount>{count}</HeadingCount> : null}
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
