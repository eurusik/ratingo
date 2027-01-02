'use client';

import type { ReactNode } from 'react';
import { buttonVariants } from '@heroui/react';
import { ChevronLeft } from 'lucide-react';
import { cn } from '@ratingo/web-core/lib';
import { openAuth } from '@/shared/auth';
import { HOME_ROUTE, MODERATION_ROUTE, MODERATION_TEAM_ROUTE } from '@/shared/config';
import { useTranslation } from '@/shared/i18n';
import {
  BackLink,
  ChipNav,
  EmptyPage,
  InPlaceLink,
  MASCOT_CARD_ACTION,
  PAGE_TITLE,
  PageHeader,
  Reveal,
  SECTION_TITLE_DESKTOP,
  SideNavItem,
  SignInPrompt,
  SPLIT_SHELL_HEADER,
  SplitShell,
} from '@/shared/ui';
import { useModerationAccess } from '../model/use-moderation-access';
import { HelpButton } from './help-button';

export type ModerationSection = 'changes' | 'team';

const SECTIONS = [
  { id: 'changes', href: MODERATION_ROUTE },
  { id: 'team', href: MODERATION_TEAM_ROUTE },
] as const satisfies { id: ModerationSection; href: string }[];

interface ModerationHeader {
  title: ReactNode;
  backHref: string;
  backLabel: string;
  isBackOnDesktop?: boolean;
  actions?: ReactNode;
}

function Header({
  title,
  backHref,
  backLabel,
  isBackOnDesktop = false,
  actions,
}: ModerationHeader) {
  return (
    <PageHeader
      title={title}
      titleClassName={SECTION_TITLE_DESKTOP}
      className={SPLIT_SHELL_HEADER}
      actions={actions}
      leading={
        <BackLink
          fallbackHref={backHref}
          aria-label={backLabel}
          className={cn(
            '-ms-2 inline-flex size-11 shrink-0 items-center justify-center rounded-full text-foreground outline-none focus-visible:outline-2 focus-visible:outline-solid focus-visible:outline-focus',
            isBackOnDesktop ? 'md:hover:bg-default' : 'md:hidden',
          )}
        >
          <ChevronLeft aria-hidden className="size-6" />
        </BackLink>
      }
    />
  );
}

function ModerationNav({ current }: { current: ModerationSection }) {
  const { dict } = useTranslation();
  const copy = dict.moderation;

  return (
    <nav aria-label={copy.sectionsLabel} className="flex w-55 shrink-0 flex-col gap-1">
      <p className={cn('mb-3 flex min-h-11 items-center', PAGE_TITLE, 'md:text-[32px]')}>
        {copy.title}
      </p>
      {SECTIONS.map(({ id, href }) => (
        <SideNavItem key={id} href={href} label={copy[id].title} isCurrent={id === current} />
      ))}
    </nav>
  );
}

function NoAccess() {
  const { dict } = useTranslation();
  const { title, text, action } = dict.moderation.noAccess;

  return (
    <Reveal className="flex flex-1 flex-col px-4 md:px-0">
      <EmptyPage mascot="stamp" title={title} text={text}>
        <InPlaceLink
          href={HOME_ROUTE}
          className={cn(buttonVariants({ variant: 'primary' }), MASCOT_CARD_ACTION)}
        >
          {action}
        </InPlaceLink>
      </EmptyPage>
    </Reveal>
  );
}

export function SectionChips({ current }: { current: ModerationSection }) {
  const { dict } = useTranslation();
  const copy = dict.moderation;

  return (
    <div className="md:hidden">
      <ChipNav
        label={copy.sectionsLabel}
        current={current}
        items={SECTIONS.map(({ id, href }) => ({
          key: id,
          href,
          replace: true,
          label: copy[id].title,
        }))}
      />
    </div>
  );
}

export function useSectionHeader(section: ModerationSection): ModerationHeader {
  const { dict } = useTranslation();
  const { title, back, [section]: copy } = dict.moderation;

  return {
    title: (
      <>
        <span className="md:hidden">{title}</span>
        <span className="hidden md:inline">{copy.title}</span>
      </>
    ),
    backHref: HOME_ROUTE,
    backLabel: back,
    actions: <HelpButton />,
  };
}

interface ModerationShellProps {
  section: ModerationSection;
  header: ModerationHeader;
  skeleton: ReactNode;
  children: ReactNode;
}

export function ModerationShell({ section, header, skeleton, children }: ModerationShellProps) {
  const { dict } = useTranslation();
  const access = useModerationAccess();

  if (access === 'checking' || access === 'granted') {
    return (
      <SplitShell nav={<ModerationNav current={section} />} header={<Header {...header} />}>
        {access === 'checking' ? skeleton : children}
      </SplitShell>
    );
  }

  return (
    <div className="flex flex-1 flex-col">
      <Header {...header} />
      {access === 'refused' ? (
        <NoAccess />
      ) : (
        <SignInPrompt {...dict.moderation.signIn} onSignIn={() => openAuth({ mode: 'login' })} />
      )}
    </div>
  );
}
