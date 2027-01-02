'use client';

import { useState, type ReactNode } from 'react';
import { Button, toast } from '@heroui/react';
import { refusePush, usePushDevice, type InstallGap, type PushState } from '@/entities/push-device';
import { InstallSteps, useTurnOnPush } from '@/features/turn-on-push';
import { interpolate, useTranslation } from '@/shared/i18n';
import {
  isAndroidDevice,
  isInstalledIosApp,
  isIpad,
  isStandaloneApp,
  track,
  useBrowserOrigin,
} from '@/shared/lib';
import { CARD_LIST, Reveal, SettingSwitch, SettingSwitchSkeleton } from '@/shared/ui';

const NOTE_ACTION = 'mt-2 min-h-tap rounded-full px-5 text-[15px] font-bold';

function DeviceRow({ children }: { children: ReactNode }) {
  return (
    <ul className={CARD_LIST}>
      <li>{children}</li>
    </ul>
  );
}

function DeviceNote({ title, children }: { title: string; children: ReactNode }) {
  return (
    <DeviceRow>
      <div className="flex flex-col items-start gap-0.5 py-3 text-[13px] leading-snug text-pretty text-muted md:py-4 md:text-sm">
        <h2 className="text-base font-normal text-foreground">{title}</h2>
        {children}
      </div>
    </DeviceRow>
  );
}

function blockedPlace(): 'ios' | 'android' | 'browser' {
  if (isInstalledIosApp()) return 'ios';
  return isAndroidDevice() && isStandaloneApp() ? 'android' : 'browser';
}

function BlockedNote() {
  const { dict } = useTranslation();
  const copy = dict.settings.notifications.device;
  const place = blockedPlace();
  const isInBrowser = place === 'browser';

  return (
    <DeviceNote title={isInBrowser ? copy.blockedInBrowser : copy.blocked}>
      <p>
        {isInBrowser ? copy.allowInBrowser : copy.allowInPhone}
        <span className="block text-foreground">{copy.path[place]}</span>
      </p>
    </DeviceNote>
  );
}

function CopyLinkButton() {
  const { dict } = useTranslation();
  const origin = useBrowserOrigin();
  const copy = dict.settings.notifications.device;

  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(origin ?? window.location.origin);
      toast(dict.common.linkCopied);
    } catch (error) {
      console.error('Copying the site address failed', { error });
      toast.danger(copy.copyFailed);
    }
  };

  return (
    <Button variant="secondary" className={NOTE_ACTION} onPress={() => void copyLink()}>
      {copy.copyLink}
    </Button>
  );
}

function InstallNote({ gap }: { gap: InstallGap }) {
  const { dict } = useTranslation();
  const copy = dict.settings.notifications.device;
  const [areStepsOpen, setAreStepsOpen] = useState(false);
  const isTablet = isIpad();
  const title = interpolate(copy.apple, { device: isTablet ? 'iPad' : 'iPhone' });

  if (gap === 'old-ios') {
    return (
      <DeviceNote title={title}>
        <p>{interpolate(copy.needsUpdate, { system: isTablet ? 'iPadOS' : 'iOS' })}</p>
      </DeviceNote>
    );
  }
  if (gap === 'in-app') {
    return (
      <DeviceNote title={title}>
        <p>{copy.needsSafari}</p>
        <CopyLinkButton />
      </DeviceNote>
    );
  }
  return (
    <>
      <DeviceNote title={title}>
        <p>{copy.needsInstall}</p>
        <Button variant="secondary" className={NOTE_ACTION} onPress={() => setAreStepsOpen(true)}>
          {dict.push.showSteps}
        </Button>
      </DeviceNote>
      <InstallSteps isOpen={areStepsOpen} onOpenChange={setAreStepsOpen} />
    </>
  );
}

function DeviceSwitch({
  isOn,
  isLost,
  isPending,
  hasNothingToSend,
}: {
  isOn: boolean;
  isLost: boolean;
  isPending: boolean;
  hasNothingToSend: boolean;
}) {
  const { dict } = useTranslation();
  const copy = dict.settings.notifications.device;
  const { turnOff } = usePushDevice();
  const { turnOn } = useTurnOnPush('settings');

  const hintOf = (): string => {
    if (isPending) return dict.push.turningOn;
    if (isLost) return copy.lost;
    if (!isOn) return interpolate(copy.off, { night: copy.night });
    if (hasNothingToSend) return copy.nothing;
    return interpolate(isStandaloneApp() || isAndroidDevice() ? copy.on : copy.onDesktop, {
      night: copy.night,
    });
  };

  const change = async (isSelected: boolean) => {
    if (!isSelected) {
      track('push_device', { action: 'off', origin: 'settings' });
      refusePush();
      await turnOff();
      return;
    }
    if ((await turnOn()) === 'failed') toast.danger(dict.push.failed);
  };

  return (
    <DeviceRow>
      <p role="status" className="sr-only">
        {isPending ? dict.push.turningOn : ''}
      </p>
      <SettingSwitch
        label={copy.label}
        hint={hintOf()}
        isSelected={isOn}
        isPending={isPending}
        onChange={(isSelected) => void change(isSelected)}
      />
    </DeviceRow>
  );
}

type KnownPushDevice = Exclude<PushState, { status: 'unknown' | 'unavailable' }>;

function KnownDevice({
  state,
  hasNothingToSend,
}: {
  state: KnownPushDevice;
  hasNothingToSend: boolean;
}) {
  switch (state.status) {
    case 'needs-install':
      return <InstallNote gap={state.gap} />;
    case 'blocked':
      return <BlockedNote />;
    case 'turning-on':
    case 'on':
    case 'off':
      return (
        <DeviceSwitch
          isOn={state.status === 'on'}
          isLost={state.status === 'off' && state.isLost}
          isPending={state.status === 'turning-on'}
          hasNothingToSend={hasNothingToSend}
        />
      );
  }
}

export function PushDeviceCard({ hasNothingToSend }: { hasNothingToSend: boolean }) {
  const { state } = usePushDevice();

  if (state.status === 'unknown') {
    return (
      <DeviceRow>
        <SettingSwitchSkeleton />
      </DeviceRow>
    );
  }
  if (state.status === 'unavailable') return null;
  return (
    <Reveal>
      <KnownDevice state={state} hasNothingToSend={hasNothingToSend} />
    </Reveal>
  );
}
