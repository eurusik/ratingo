import { ChevronLeft } from 'lucide-react';
import { cn } from '@ratingo/web-core/lib';
import { BackLink } from '../back-link/back-link';
import { SUB_PAGE_TOP_BAR_SLOT, SubPageTopBarFrame } from './sub-page-top-bar-frame';

interface SubPageNavigationProps {
  title: string;
  backHref: string;
  backLabel: string;
}

export function SubPageTopBar({ title, backHref, backLabel }: SubPageNavigationProps) {
  return (
    <SubPageTopBarFrame
      leading={
        <BackLink
          fallbackHref={backHref}
          aria-label={backLabel}
          className={cn(SUB_PAGE_TOP_BAR_SLOT, 'rounded-full text-foreground')}
        >
          <ChevronLeft aria-hidden className="size-6" />
        </BackLink>
      }
      title={<span className="min-w-0 truncate text-base font-bold">{title}</span>}
    />
  );
}

export function SubPageBackLink({ title, backHref, backLabel }: SubPageNavigationProps) {
  return (
    <BackLink
      fallbackHref={backHref}
      aria-label={backLabel}
      className="-ms-1 hidden min-h-tap items-center gap-1 self-start text-[15px] font-semibold text-muted no-underline hover:text-foreground md:inline-flex"
    >
      <ChevronLeft aria-hidden className="size-5" />
      {title}
    </BackLink>
  );
}
