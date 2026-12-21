'use client';

import { usePathname } from 'next/navigation';
import { Button } from '@heroui/react';
import { useAuth } from '@ratingo/web-core/auth';
import { cn } from '@ratingo/web-core/lib';
import { openAuth } from '@/shared/auth';
import {
  CALENDAR_ROUTE,
  HOME_ROUTE,
  MY_ROUTE,
  NAV_ROUTES,
  NOTIFICATIONS_ROUTE,
  isBrowsePath,
  isMediaDetailsPath,
  isNavRouteActive,
  isPersonPath,
  isSettingsPath,
} from '@/shared/config';
import { useTranslation } from '@/shared/i18n';
import { LAUNCH_TARGET_PROPS } from '@/shared/lib';
import { BRAND_LOCKUP_STYLE, BrandMark, Container, InPlaceLink } from '@/shared/ui';
import { NotificationBell } from './notification-bell';
import { ProfileMenu } from './profile-menu';
import { SearchTrigger } from './search-trigger';

const LINK_CLASS =
  'inline-flex min-h-tap items-center rounded-full px-3.5 text-muted no-underline transition-colors hover:text-foreground aria-[current=page]:bg-accent-soft aria-[current=page]:font-semibold aria-[current=page]:text-accent-soft-foreground focus-visible:outline-2 focus-visible:outline-focus';

const PHONE_ACCOUNT_ROUTES = new Set([HOME_ROUTE]);

const OWN_PHONE_HEADER_ROUTES = new Set([CALENDAR_ROUTE, MY_ROUTE, NOTIFICATIONS_ROUTE]);

function hasOwnPhoneHeader(pathname: string): boolean {
  return (
    isMediaDetailsPath(pathname) ||
    isPersonPath(pathname) ||
    isBrowsePath(pathname) ||
    isSettingsPath(pathname) ||
    OWN_PHONE_HEADER_ROUTES.has(pathname)
  );
}

function AccountControls() {
  const { dict } = useTranslation();
  const { user, isLoading } = useAuth();

  if (isLoading) {
    return (
      <span aria-hidden className="invisible">
        <Button size="sm" className="phone-tap-target">
          {dict.header.signIn}
        </Button>
      </span>
    );
  }
  if (!user) {
    return (
      <Button size="sm" className="phone-tap-target" onPress={() => openAuth()}>
        {dict.header.signIn}
      </Button>
    );
  }

  return (
    <>
      <NotificationBell />
      <ProfileMenu user={user} />
    </>
  );
}

export function SiteHeader() {
  const pathname = usePathname() ?? '';
  const { dict } = useTranslation();
  const showsAccountOnPhone = PHONE_ACCOUNT_ROUTES.has(pathname);
  const hidesOnPhone = hasOwnPhoneHeader(pathname);

  return (
    <header
      className={cn(
        'pt-safe-top pr-safe-right pl-safe-left md:sticky md:top-0 md:z-30 md:[view-transition-name:site-header] md:border-b md:border-separator md:bg-background/90 md:backdrop-blur-xl',
        hidesOnPhone && 'hidden md:block',
      )}
    >
      <Container className="flex h-16 items-center gap-4">
        <InPlaceLink
          href={HOME_ROUTE}
          aria-label={dict.nav.home}
          translate="no"
          {...LAUNCH_TARGET_PROPS}
          className="inline-flex min-h-tap items-center text-foreground no-underline"
          style={BRAND_LOCKUP_STYLE}
        >
          <BrandMark />
        </InPlaceLink>
        <nav aria-label={dict.nav.label} className="hidden flex-1 items-center gap-1 md:flex">
          {NAV_ROUTES.map((route) => (
            <InPlaceLink
              key={route.section}
              href={route.href}
              className={LINK_CLASS}
              aria-current={isNavRouteActive(route, pathname) ? 'page' : undefined}
            >
              {dict.nav[route.section]}
            </InPlaceLink>
          ))}
        </nav>
        <div className="flex-1 md:hidden" />
        <div className="hidden md:block">
          <SearchTrigger />
        </div>
        <div
          className={`items-center justify-end gap-1 md:min-w-23 ${showsAccountOnPhone ? 'flex' : 'hidden md:flex'}`}
        >
          <AccountControls />
        </div>
      </Container>
    </header>
  );
}
