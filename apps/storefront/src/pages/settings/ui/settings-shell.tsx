'use client';

import { useRef, type ReactNode } from 'react';
import { useAuth } from '@ratingo/web-core/auth';
import { openAuth } from '@/shared/auth';
import { useTranslation } from '@/shared/i18n';
import { Reveal, SignInPrompt, SplitShell } from '@/shared/ui';
import { LeaveGuardContext, type LeaveGuard } from '../model/leave-guard';
import type { SettingsPage, SettingsSection } from '../model/settings-sections';
import { PhoneBar, SectionHeader, type HeaderProgress, type StepBack } from './settings-headers';
import { SettingsNav } from './settings-nav';

interface SettingsShellHeader {
  current: SettingsSection;
  phoneTitle: string;
  desktopTitle: string;
  backTo?: 'settings' | 'my';
}

interface SettingsShellProps extends SettingsShellHeader {
  stepBack?: StepBack;
  progress?: HeaderProgress;
  revealsOwnContent?: boolean;
  skeleton: ReactNode;
  loadingSubtitle?: string;
  children: ReactNode;
}

export function useShellHeader(page: SettingsPage): SettingsShellHeader {
  const { dict } = useTranslation();
  const copy = dict.settings;
  if (page === 'home') {
    return {
      current: 'profile',
      phoneTitle: copy.title,
      desktopTitle: copy.sections.profile,
      backTo: 'my',
    };
  }
  const title = copy.sections[page];
  return { current: page, phoneTitle: title, desktopTitle: title };
}

export function SettingsShell({
  current,
  phoneTitle,
  desktopTitle,
  backTo,
  stepBack,
  progress,
  revealsOwnContent = false,
  skeleton,
  loadingSubtitle,
  children,
}: SettingsShellProps) {
  const { dict } = useTranslation();
  const { user, isLoading } = useAuth();
  const leaveGuard = useRef<LeaveGuard | null>(null);
  const phoneBar = (
    <PhoneBar title={phoneTitle} backTo={backTo} stepBack={stepBack} progress={progress} />
  );

  if (!isLoading && !user) {
    return (
      <div className="flex flex-1 flex-col">
        {phoneBar}
        <SectionHeader title={desktopTitle} />
        <SignInPrompt {...dict.settings.signIn} onSignIn={() => openAuth({ mode: 'login' })} />
      </div>
    );
  }

  return (
    <LeaveGuardContext value={leaveGuard}>
      <SplitShell nav={<SettingsNav current={current} />} header={phoneBar}>
        {user ? (
          <Reveal isEnabled={!revealsOwnContent} className="flex flex-1 flex-col gap-3">
            {children}
          </Reveal>
        ) : (
          <>
            <SectionHeader title={desktopTitle} subtitle={loadingSubtitle} />
            {skeleton}
          </>
        )}
      </SplitShell>
    </LeaveGuardContext>
  );
}
