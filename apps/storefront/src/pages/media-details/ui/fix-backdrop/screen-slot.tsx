'use client';

import { useId, type ReactNode } from 'react';
import { Button, Chip } from '@heroui/react';
import { Monitor, Smartphone } from 'lucide-react';
import { useTranslation } from '@/shared/i18n';
import type { Screen } from '@/pages/media-details/model/fix-backdrop/backdrop-plan';
import { RETURN_FOCUS } from '../fix-steps/step-screen';

const ICONS = { phone: Smartphone, desktop: Monitor } as const satisfies Record<Screen, unknown>;

export function ScreenName({ screen }: { screen: Screen }) {
  const Icon = ICONS[screen];

  return (
    <>
      <Icon aria-hidden className="size-4 shrink-0" />
      {useTranslation().dict.fixBackdrop.screens[screen]}
    </>
  );
}

const CHOICE = 'min-h-tap rounded-full px-4 text-[15px]';

interface ScreenSlotProps {
  screen: Screen;
  isNew: boolean;
  isReturning: boolean;
  isDisabled: boolean;
  children: ReactNode;
  onPickAnother: () => void;
  onKeepSite?: () => void;
  onBringBackNew?: () => void;
}

export function ScreenSlot({
  screen,
  isNew,
  isReturning,
  isDisabled,
  children,
  onPickAnother,
  onKeepSite,
  onBringBackNew,
}: ScreenSlotProps) {
  const copy = useTranslation().dict.fixBackdrop;
  const headingId = useId();

  return (
    <section aria-labelledby={headingId} className="flex min-w-0 flex-col gap-3">
      <div className="flex min-h-8 items-center gap-2">
        <h3 id={headingId} className="flex items-center gap-2 text-[17px] font-bold">
          <ScreenName screen={screen} />
        </h3>
        <Chip size="sm" variant="soft" color={isNew ? 'accent' : 'default'} role="status">
          {isNew ? copy.isNew : copy.asNow}
        </Chip>
      </div>
      {children}
      <div className="flex flex-wrap gap-2">
        <Button
          variant="secondary"
          isDisabled={isDisabled}
          aria-describedby={headingId}
          onPress={onPickAnother}
          {...(isReturning ? RETURN_FOCUS : {})}
          className={CHOICE}
        >
          {copy.pickAnother}
        </Button>
        {onKeepSite || onBringBackNew ? (
          <Button
            variant="ghost"
            isDisabled={isDisabled}
            aria-describedby={headingId}
            onPress={onKeepSite ?? onBringBackNew}
            className={CHOICE}
          >
            {onKeepSite ? copy.keep : copy.bringBackNew}
          </Button>
        ) : null}
      </div>
    </section>
  );
}
