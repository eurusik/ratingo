'use client';

import type { MouseEvent } from 'react';
import { usePathname } from 'next/navigation';
import { Button, Skeleton } from '@heroui/react';
import { useAuth } from '@ratingo/web-core/auth';
import { cn } from '@ratingo/web-core/lib';
import { teamRoleOf } from '@/entities/team-role';
import { openAuth } from '@/shared/auth';
import {
  CALENDAR_ROUTE,
  HOME_ROUTE,
  MY_ROUTE,
  MY_STATS_ROUTE,
  NAV_ROUTES,
  NOTIFICATIONS_ROUTE,
  isBrowsePath,
  isMediaDetailsPath,
  isModerationPath,
  isNavRouteActive,
  isPersonPath,
  isSettingsPath,
} from '@/shared/config';
import { useTranslation } from '@/shared/i18n';
import { LAUNCH_TARGET_PROPS, fadeInOnNextRouteCommit, isPlainClick } from '@/shared/lib';
import {
  BRAND_ICON_EM,
  BRAND_LOCKUP_STYLE,
  BrandMark,
  Container,
  InPlaceLink,
  PHONE_HEADER_LINE,
} from '@/shared/ui';
import { useExpectsUser } from '../model/use-expects-user';
import { NotificationBell } from './notification-bell';
import { PhoneAccount } from './phone-account';
import { ProfileDropdown } from './profile-dropdown';
import { RoleTint } from './role-tint';
import { SearchTrigger } from './search-trigger';

const LINK_CLASS =
  'inline-flex min-h-tap items-center rounded-full px-3.5 text-muted no-underline transition-colors hover:text-foreground aria-[current=page]:bg-accent-soft aria-[current=page]:font-semibold aria-[current=page]:text-accent-soft-foreground focus-visible:outline-2 focus-visible:outline-focus';

const PHONE_ACCOUNT_ROUTES = new Set([HOME_ROUTE]);

const OWN_PHONE_HEADER_ROUTES = new Set([
  CALENDAR_ROUTE,
  MY_ROUTE,
  MY_STATS_ROUTE,
  NOTIFICATIONS_ROUTE,
]);

function hasOwnPhoneHeader(pathname: string): boolean {
  return (
    isMediaDetailsPath(pathname) ||
    isPersonPath(pathname) ||
    isBrowsePath(pathname) ||
    isSettingsPath(pathname) ||
    isModerationPath(pathname) ||
    OWN_PHONE_HEADER_ROUTES.has(pathname)
  );
}

function DesktopAccountSkeleton() {
  return (
    <>
      <Skeleton aria-hidden className="m-1.5 size-8 rounded-full" />
      <Skeleton aria-hidden className="m-1.5 size-8 rounded-full" />
    </>
  );
}

function DesktopAccount() {
  const { dict } = useTranslation();
  const { user, isLoading } = useAuth();
  const expectsUser = useExpectsUser();

  if (isLoading && expectsUser) return <DesktopAccountSkeleton />;
  if (isLoading) {
    return (
      <span aria-hidden className="invisible">
        <Button size="sm">{dict.header.signIn}</Button>
      </span>
    );
  }
  if (!user) {
    return (
      <Button size="sm" onPress={() => openAuth()}>
        {dict.header.signIn}
      </Button>
    );
  }

  return (
    <>
      <NotificationBell />
      <ProfileDropdown user={user} />
    </>
  );
}

export function SiteHeader() {
  const pathname = usePathname() ?? '';
  const { dict } = useTranslation();
  const role = teamRoleOf(useAuth().user);
  const showsAccountOnPhone = PHONE_ACCOUNT_ROUTES.has(pathname);
  const hidesOnPhone = hasOwnPhoneHeader(pathname);

  const openSection = (event: MouseEvent<HTMLAnchorElement>) => {
    if (!isPlainClick(event) || event.currentTarget.pathname === pathname) return;
    fadeInOnNextRouteCommit();
  };

  return (
    <header
      className={cn(
        'relative isolate pt-(--page-top) pr-safe-right pl-safe-left md:sticky md:top-0 md:z-30 md:pt-safe-top md:[view-transition-name:site-header] md:border-b md:border-separator md:bg-background/90 md:backdrop-blur-xl',
        hidesOnPhone && 'hidden md:block',
      )}
    >
      {role ? <RoleTint role={role} /> : null}
      <Container className={cn(PHONE_HEADER_LINE, 'gap-4 md:h-16')}>
        <InPlaceLink
          href={HOME_ROUTE}
          onClick={openSection}
          aria-label={dict.nav.home}
          translate="no"
          {...LAUNCH_TARGET_PROPS}
          className="inline-flex min-h-tap items-center text-[20.25px] text-foreground no-underline transition-opacity hover:opacity-85 md:text-[18px]"
          style={BRAND_LOCKUP_STYLE}
        >
          <BrandMark size={BRAND_ICON_EM} />
        </InPlaceLink>
        <nav aria-label={dict.nav.label} className="hidden flex-1 items-center gap-1 md:flex">
          {NAV_ROUTES.map((route) => (
            <InPlaceLink
              key={route.section}
              href={route.href}
              onClick={openSection}
              className={LINK_CLASS}
              aria-current={isNavRouteActive(route, pathname) ? 'page' : undefined}
            >
              {dict.nav[route.section]}
            </InPlaceLink>
          ))}
        </nav>
        <div className="flex-1 md:hidden" />
        <div className="hidden w-48 min-w-0 md:block lg:w-64 xl:w-80">
          <SearchTrigger />
        </div>
        <div className="hidden min-w-23 items-center justify-end gap-1 md:flex">
          <DesktopAccount />
        </div>
        {showsAccountOnPhone ? <PhoneAccount /> : null}
      </Container>
    </header>
  );
}
