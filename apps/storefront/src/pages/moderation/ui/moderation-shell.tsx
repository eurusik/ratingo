'use client';

import type { ReactNode } from 'react';
import { buttonVariants } from '@heroui/react';
import { ChevronLeft } from 'lucide-react';
import { useAuth } from '@ratingo/web-core/auth';
import { cn } from '@ratingo/web-core/lib';
import { openAuth } from '@/shared/auth';
import { HOME_ROUTE, MODERATION_ROUTE } from '@/shared/config';
import { useTranslation } from '@/shared/i18n';
import {
  BackLink,
  EmptyPage,
  InPlaceLink,
  MASCOT_CARD_ACTION,
  PAGE_TITLE,
  PageHeader,
  SECTION_TITLE_DESKTOP,
  SideNavItem,
  SignInPrompt,
  SPLIT_SHELL_HEADER,
  SplitShell,
} from '@/shared/ui';

interface ModerationHeader {
  title: string;
  backHref: string;
  backLabel: string;
  isBackOnDesktop?: boolean;
}

function Header({ title, backHref, backLabel, isBackOnDesktop = false }: ModerationHeader) {
  return (
    <PageHeader
      title={title}
      titleClassName={SECTION_TITLE_DESKTOP}
      className={SPLIT_SHELL_HEADER}
      leading={
        <BackLink
          fallbackHref={backHref}
          aria-label={backLabel}
          className={cn(
            '-ms-2 inline-flex size-11 shrink-0 items-center justify-center rounded-full text-foreground outline-none focus-visible:outline-2 focus-visible:outline-focus',
            isBackOnDesktop ? 'md:hover:bg-default' : 'md:hidden',
          )}
        >
          <ChevronLeft aria-hidden className="size-6" />
        </BackLink>
      }
    />
  );
}

function ModerationNav() {
  const { dict } = useTranslation();
  const copy = dict.moderation;

  return (
    <nav aria-label={copy.sectionsLabel} className="flex w-55 shrink-0 flex-col gap-1">
      <p className={cn('mb-3 flex min-h-11 items-center', PAGE_TITLE, 'md:text-[32px]')}>
        {copy.title}
      </p>
      <SideNavItem href={MODERATION_ROUTE} label={copy.changes.title} isCurrent />
    </nav>
  );
}

function NoAccess() {
  const { dict } = useTranslation();
  const { title, text, action } = dict.moderation.noAccess;

  return (
    <div className="flex flex-1 flex-col px-4 md:px-0">
      <EmptyPage mascot="box" title={title} text={text}>
        <InPlaceLink
          href={HOME_ROUTE}
          className={cn(buttonVariants({ variant: 'primary' }), MASCOT_CARD_ACTION)}
        >
          {action}
        </InPlaceLink>
      </EmptyPage>
    </div>
  );
}

interface ModerationShellProps {
  header: ModerationHeader;
  skeleton: ReactNode;
  children: ReactNode;
}

export function ModerationShell({ header, skeleton, children }: ModerationShellProps) {
  const { dict } = useTranslation();
  const { isLoading, isAuthenticated, isAdmin } = useAuth();

  if (isLoading || isAdmin) {
    return (
      <SplitShell nav={<ModerationNav />} header={<Header {...header} />}>
        {isLoading ? skeleton : children}
      </SplitShell>
    );
  }

  return (
    <div className="flex flex-1 flex-col">
      <Header {...header} />
      {isAuthenticated ? (
        <NoAccess />
      ) : (
        <SignInPrompt {...dict.moderation.signIn} onSignIn={() => openAuth({ mode: 'login' })} />
      )}
    </div>
  );
}
