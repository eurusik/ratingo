import type { ReactNode } from 'react';
import { cn } from '@ratingo/web-core/lib';
import { MOVING_BLOCK } from '../model/refresh/moving-block';

interface DetailsSectionProps {
  id: string;
  title: string;
  switcher?: ReactNode;
  actions?: ReactNode;
  children: ReactNode;
}

const SECTION_TITLE = 'text-xl font-extrabold tracking-tight md:text-2xl';

export function DetailsSection({ id, title, switcher, actions, children }: DetailsSectionProps) {
  return (
    <section {...MOVING_BLOCK} aria-labelledby={id} className="flex flex-col gap-2.5 md:gap-3">
      <div className="flex items-center justify-between gap-3">
        <h2 id={id} className={cn(switcher ? 'sr-only' : SECTION_TITLE)}>
          {title}
        </h2>
        {switcher}
        {actions}
      </div>
      {children}
    </section>
  );
}
