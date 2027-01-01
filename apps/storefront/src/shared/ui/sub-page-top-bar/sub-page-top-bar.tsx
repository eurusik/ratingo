import { ChevronLeft } from 'lucide-react';
import { cn } from '@ratingo/web-core/lib';
import { BackLink } from '../back-link/back-link';
import { SwitchedReveal } from '../reveal/reveal';
import {
  SUB_PAGE_TITLE,
  SUB_PAGE_TOP_BAR_SLOT,
  SubPageTopBarFrame,
} from './sub-page-top-bar-frame';

interface SubPageNavigationProps {
  title: string;
  backHref: string;
  backLabel: string;
}

export function SubPageTopBar({
  title,
  backHref,
  backLabel,
  hasToolbarBelow,
}: SubPageNavigationProps & { hasToolbarBelow?: boolean }) {
  return (
    <SubPageTopBarFrame
      hasToolbarBelow={hasToolbarBelow}
      leading={
        <BackLink
          fallbackHref={backHref}
          aria-label={backLabel}
          className={cn(SUB_PAGE_TOP_BAR_SLOT, 'rounded-full text-foreground')}
        >
          <ChevronLeft aria-hidden className="size-6" />
        </BackLink>
      }
      title={
        <SwitchedReveal className="min-w-0 truncate text-base font-bold">{title}</SwitchedReveal>
      }
    />
  );
}

type SubPageBackLinkLook = 'crumb' | 'title';

const BACK_LINK_LOOK: Record<SubPageBackLinkLook, { link: string; icon: string }> = {
  crumb: {
    link: 'text-[15px] font-semibold text-muted hover:text-foreground',
    icon: 'size-5',
  },
  title: {
    link: cn(SUB_PAGE_TITLE, '-ms-1.5 text-foreground hover:text-accent'),
    icon: 'size-7 shrink-0',
  },
};

export function SubPageBackLink({
  title,
  backHref,
  backLabel,
  look = 'crumb',
}: SubPageNavigationProps & { look?: SubPageBackLinkLook }) {
  return (
    <BackLink
      fallbackHref={backHref}
      aria-label={backLabel}
      className={cn(
        '-ms-1 hidden min-h-tap items-center gap-1 self-start no-underline md:inline-flex',
        BACK_LINK_LOOK[look].link,
      )}
    >
      <ChevronLeft aria-hidden className={BACK_LINK_LOOK[look].icon} />
      {title}
    </BackLink>
  );
}
