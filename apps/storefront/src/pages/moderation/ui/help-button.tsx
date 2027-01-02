'use client';

import { useEffect, useState } from 'react';
import { Button } from '@heroui/react';
import { CircleHelp } from 'lucide-react';
import { useAuth } from '@ratingo/web-core/auth';
import { ModeratorWelcomeDialog, openModeratorHelp } from '@/features/welcome-moderator';
import { useTranslation } from '@/shared/i18n';
import { preloadWhenIdle } from '@/shared/lib';
import { AppearingReveal } from '@/shared/ui';

export function HelpButton() {
  const { dict } = useTranslation();
  const { canModerate } = useAuth();
  const [hasRoleArrivedLate] = useState(!canModerate);
  useEffect(
    () => (canModerate ? preloadWhenIdle(ModeratorWelcomeDialog.preload) : undefined),
    [canModerate],
  );
  if (!canModerate) return null;

  return (
    <AppearingReveal isEnabled={hasRoleArrivedLate}>
      <Button
        isIconOnly
        variant="ghost"
        aria-label={dict.moderation.help}
        onPress={openModeratorHelp}
        className="size-11 rounded-full text-foreground"
      >
        <CircleHelp aria-hidden className="size-5.5" />
      </Button>
    </AppearingReveal>
  );
}
