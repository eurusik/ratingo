'use client';

import { useEffect, useState, type CSSProperties, type MouseEvent } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { Button } from '@heroui/react';
import { CalendarDays, Compass, Library, Search, Star, type LucideIcon } from 'lucide-react';
import { useUnreadNotificationCount } from '@/entities/notification';
import { openSearch } from '@/features/search';
import { useWarmCalendar } from '@/pages/calendar';
import { NAV_ROUTES, isNavRouteActive, type NavSection } from '@/shared/config';
import { useTranslation } from '@/shared/i18n';
import {
  isPlainClick,
  isStandaloneApp,
  navigateToTab,
  rememberTabPlace,
  tabPlace,
} from '@/shared/lib';
import { InPlaceLink, scrollToTop } from '@/shared/ui';

const SECTION_ICONS: Record<NavSection, LucideIcon> = {
  today: Star,
  browse: Compass,
  calendar: CalendarDays,
  my: Library,
};

function scrollsBackUp(event: MouseEvent<HTMLAnchorElement>, href: string, pathname: string) {
  return isPlainClick(event) && pathname === href && window.scrollY > 0;
}

function activeSectionOf(pathname: string): NavSection | undefined {
  return NAV_ROUTES.find((route) => isNavRouteActive(route, pathname))?.section;
}

function useLastKnown<T>(value: T | undefined): T | undefined {
  const [last, setLast] = useState(value);
  if (value !== undefined && value !== last) setLast(value);
  return value ?? last;
}

const FULLY_PREFETCHED_SECTIONS: ReadonlySet<NavSection> = new Set(['my']);

const WARM_TABS_TIMEOUT_MS = 3000;
const WARM_TABS_DELAY_WITHOUT_IDLE_MS = 300;
const SLOW_CONNECTION = /(^|-)2g$/;

interface NetworkHints {
  saveData?: boolean;
  effectiveType?: string;
}

function canWarmTabs(): boolean {
  const connection = (navigator as Navigator & { connection?: NetworkHints }).connection;
  return !connection?.saveData && !SLOW_CONNECTION.test(connection?.effectiveType ?? '');
}

const FIRST_INTERACTION_EVENTS = ['pointerdown', 'keydown', 'scroll'] as const;

function afterIdle(run: () => void): () => void {
  if (typeof requestIdleCallback !== 'function') {
    const timer = setTimeout(run, WARM_TABS_DELAY_WITHOUT_IDLE_MS);
    return () => clearTimeout(timer);
  }
  const handle = requestIdleCallback(run, { timeout: WARM_TABS_TIMEOUT_MS });
  return () => cancelIdleCallback(handle);
}

function useTabsWarm(): boolean {
  const [isWarm, setIsWarm] = useState(false);
  useEffect(() => {
    if (!canWarmTabs()) return;
    const warm = () => setIsWarm(true);
    if (isStandaloneApp()) return afterIdle(warm);
    let cancelIdle: (() => void) | undefined;
    const onFirstInteraction = () => {
      stopListening();
      cancelIdle = afterIdle(warm);
    };
    const stopListening = () =>
      FIRST_INTERACTION_EVENTS.forEach((type) =>
        window.removeEventListener(type, onFirstInteraction),
      );
    FIRST_INTERACTION_EVENTS.forEach((type) =>
      window.addEventListener(type, onFirstInteraction, { once: true, passive: true }),
    );
    return () => {
      stopListening();
      cancelIdle?.();
    };
  }, []);
  return isWarm;
}

function useHighlightedSection(pathname: string) {
  const [pendingSection, setPendingSection] = useState<NavSection | null>(null);
  const [settledPathname, setSettledPathname] = useState(pathname);
  if (settledPathname !== pathname) {
    setSettledPathname(pathname);
    setPendingSection(null);
  }
  return [pendingSection ?? activeSectionOf(pathname), setPendingSection] as const;
}

const TAB_INDICATOR =
  'pointer-events-none absolute inset-y-1.5 start-1.5 w-[calc((100%-0.75rem)/var(--tab-count))] translate-x-[calc(var(--tab-index)*100%)] rounded-full bg-accent-soft transition-[translate,opacity] duration-[380ms] ease-[cubic-bezier(0.34,1.36,0.64,1)] motion-reduce:transition-none';

const FLOATING_SURFACE =
  'border border-border bg-surface/90 shadow-overlay backdrop-blur-xl backdrop-saturate-150';

export function MobileDock() {
  const pathname = usePathname() ?? '';
  const { dict } = useTranslation();
  const hasUnread = useUnreadNotificationCount() > 0;
  const router = useRouter();
  const areTabsWarm = useTabsWarm();
  useWarmCalendar(areTabsWarm);
  const [highlightedSection, highlight] = useHighlightedSection(pathname);
  const indicatorSection = useLastKnown(highlightedSection);
  const indicatorStyle = {
    '--tab-count': NAV_ROUTES.length,
    '--tab-index': NAV_ROUTES.findIndex((route) => route.section === indicatorSection),
  } as CSSProperties;

  const openTab = (event: MouseEvent<HTMLAnchorElement>, route: (typeof NAV_ROUTES)[number]) => {
    if (scrollsBackUp(event, route.href, pathname)) {
      event.preventDefault();
      scrollToTop({ movesFocus: false });
      return;
    }
    if (!isPlainClick(event)) return;
    event.preventDefault();
    const currentSection = activeSectionOf(pathname);
    if (currentSection) rememberTabPlace(currentSection);
    const target =
      currentSection === route.section ? route.href : tabPlace(route.section, route.href);
    navigateToTab(target, () => {
      highlight(route.section);
      router.push(target, { scroll: false });
    });
  };

  return (
    <div className="flex items-center gap-2.5 px-4 [view-transition-name:mobile-dock] pr-[max(1rem,var(--safe-right))] pb-[calc(var(--safe-bottom)+0.75rem)] pl-[max(1rem,var(--safe-left))] select-none [-webkit-touch-callout:none]">
      <nav
        aria-label={dict.nav.label}
        className={`relative flex h-tab-bar flex-1 items-center rounded-full px-1.5 ${FLOATING_SURFACE}`}
      >
        <span
          aria-hidden
          data-tab-indicator
          style={indicatorStyle}
          className={`${TAB_INDICATOR} ${highlightedSection ? 'opacity-100' : 'opacity-0'}`}
        />
        {NAV_ROUTES.map((route) => {
          const Icon = SECTION_ICONS[route.section];
          const showsUnread = hasUnread && route.section === 'my';
          const isActive = isNavRouteActive(route, pathname);
          return (
            <InPlaceLink
              key={route.section}
              href={route.href}
              prefetch={
                areTabsWarm || FULLY_PREFETCHED_SECTIONS.has(route.section) ? true : undefined
              }
              onClick={(event) => openTab(event, route)}
              aria-current={isActive ? 'page' : undefined}
              aria-label={showsUnread ? dict.nav.myUnread : undefined}
              data-highlighted={highlightedSection === route.section || undefined}
              className="relative flex h-[calc(var(--spacing-tab-bar)-0.75rem)] min-w-0 flex-1 flex-col items-center justify-center gap-0.5 rounded-full text-[11px] leading-tight font-medium text-muted no-underline transition-colors active:bg-default/60 data-highlighted:font-semibold data-highlighted:text-accent-soft-foreground focus-visible:outline-2 focus-visible:outline-focus"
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
            </InPlaceLink>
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
