'use client';

import { useRef, type ReactNode } from 'react';
import { useAuth } from '@ratingo/web-core/auth';
import { openAuth } from '@/shared/auth';
import { useTranslation } from '@/shared/i18n';
import { SignInPrompt, SplitShell } from '@/shared/ui';
import { LeaveGuardContext, type LeaveGuard } from '../model/leave-guard';
import type { SettingsSection } from '../model/settings-sections';
import { PhoneBar, SectionHeader, type StepBack } from './settings-headers';
import { SettingsNav } from './settings-nav';

export interface SettingsShellHeader {
  current: SettingsSection;
  phoneTitle: string;
  desktopTitle: string;
  backTo?: 'settings' | 'my';
  skeleton: ReactNode;
}

type SettingsShellProps = SettingsShellHeader & {
  stepBack?: StepBack;
  loadingSubtitle?: string;
} & ({ isPending: true; children?: never } | { isPending?: false; children: ReactNode });

export function SettingsShell({
  current,
  phoneTitle,
  desktopTitle,
  backTo,
  stepBack,
  skeleton,
  loadingSubtitle,
  isPending = false,
  children,
}: SettingsShellProps) {
  const { dict } = useTranslation();
  const { user, isLoading } = useAuth();
  const leaveGuard = useRef<LeaveGuard | null>(null);
  const phoneBar = <PhoneBar title={phoneTitle} backTo={backTo} stepBack={stepBack} />;

  if (!isPending && !isLoading && !user) {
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
        {user && !isPending ? (
          children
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
