'use client';

import { useState, type MouseEvent } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Button } from '@heroui/react';
import { CalendarDays, Compass, Library, Search, Star, type LucideIcon } from 'lucide-react';
import { useUnreadNotificationCount } from '@/entities/notification';
import { openSearch } from '@/features/search';
import { NAV_ROUTES, isNavRouteActive, type NavSection } from '@/shared/config';
import { useTranslation } from '@/shared/i18n';
import { scrollToTop } from '@/shared/ui';

const SECTION_ICONS: Record<NavSection, LucideIcon> = {
  today: Star,
  browse: Compass,
  calendar: CalendarDays,
  my: Library,
};

function scrollsBackUp(event: MouseEvent<HTMLAnchorElement>, href: string, pathname: string) {
  const isPlainClick =
    event.button === 0 && !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey;
  return isPlainClick && pathname === href && window.scrollY > 0;
}

const FULLY_PREFETCHED_SECTIONS: ReadonlySet<NavSection> = new Set(['my']);

interface PendingTab {
  section: NavSection;
  leaving: string;
}

function useHighlightedSection(pathname: string) {
  const [pending, setPending] = useState<PendingTab | null>(null);
  const activeSection = NAV_ROUTES.find((route) => isNavRouteActive(route, pathname))?.section;
  const highlighted = pending?.leaving === pathname ? pending.section : activeSection;
  const highlight = (section: NavSection) => setPending({ section, leaving: pathname });
  return [highlighted, highlight] as const;
}

const FLOATING_SURFACE =
  'border border-border bg-surface/90 shadow-overlay backdrop-blur-xl backdrop-saturate-150';

export function MobileDock() {
  const pathname = usePathname() ?? '';
  const { dict } = useTranslation();
  const hasUnread = useUnreadNotificationCount() > 0;
  const [highlightedSection, highlight] = useHighlightedSection(pathname);

  return (
    <div className="flex items-center gap-2.5 px-4 [view-transition-name:mobile-dock] pr-[max(1rem,var(--safe-right))] pb-[calc(var(--safe-bottom)+0.75rem)] pl-[max(1rem,var(--safe-left))] select-none [-webkit-touch-callout:none]">
      <nav
        aria-label={dict.nav.label}
        className={`flex h-tab-bar flex-1 items-center rounded-full px-1.5 ${FLOATING_SURFACE}`}
      >
        {NAV_ROUTES.map((route) => {
          const Icon = SECTION_ICONS[route.section];
          const showsUnread = hasUnread && route.section === 'my';
          const isActive = isNavRouteActive(route, pathname);
          return (
            <Link
              key={route.section}
              href={route.href}
              prefetch={FULLY_PREFETCHED_SECTIONS.has(route.section) ? true : undefined}
              onNavigate={() => highlight(route.section)}
              onClick={(event) => {
                if (!scrollsBackUp(event, route.href, pathname)) return;
                event.preventDefault();
                scrollToTop({ movesFocus: false });
              }}
              aria-current={isActive ? 'page' : undefined}
              aria-label={showsUnread ? dict.nav.myUnread : undefined}
              data-highlighted={highlightedSection === route.section || undefined}
              className="flex h-[calc(var(--spacing-tab-bar)-0.75rem)] min-w-0 flex-1 flex-col items-center justify-center gap-0.5 rounded-full text-[11px] leading-tight font-medium text-muted no-underline transition-colors active:bg-default data-highlighted:bg-accent-soft data-highlighted:font-semibold data-highlighted:text-accent-soft-foreground focus-visible:outline-2 focus-visible:outline-focus"
            >
              <span className="relative flex">
                <Icon aria-hidden className="size-[22px]" />
                {showsUnread ? (
                  <span
                    aria-hidden
                    className="absolute -end-1 -top-0.5 size-2.5 rounded-full border-2 border-surface bg-accent"
                  />
                ) : null}
              </span>
              <span className="max-w-full truncate">{dict.nav[route.section]}</span>
            </Link>
          );
        })}
      </nav>
      <Button
        isIconOnly
        variant="ghost"
        aria-label={dict.nav.search}
        onPress={openSearch}
        className={`size-tab-bar shrink-0 rounded-full text-foreground ${FLOATING_SURFACE}`}
      >
        <Search aria-hidden className="size-6" />
      </Button>
    </div>
  );
}
