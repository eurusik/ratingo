'use client';

import { DESKTOP_MEDIA_QUERY } from '@/shared/config';
import { useTranslation } from '@/shared/i18n';
import { useIsInstalledIosApp, useMediaQuery } from '@/shared/lib';
import { AnnouncementDialog, BrandIcon, SheetAction } from '@/shared/ui';
import { useConfettiBurst } from './confetti-burst';
import { DESKTOP_HIGHLIGHTS, PHONE_HIGHLIGHTS, WhatsNewHighlights } from './whats-new-highlights';

interface WhatsNewDialogProps {
  isOpen: boolean;
  onDismiss: () => void;
}

export function WhatsNewDialog({ isOpen, onDismiss }: WhatsNewDialogProps) {
  const { dict } = useTranslation();
  const isDesktop = useMediaQuery(DESKTOP_MEDIA_QUERY);
  const hasIosIconHint = useIsInstalledIosApp();
  useConfettiBurst(isOpen);

  return (
    <AnnouncementDialog
      isOpen={isOpen}
      onDismiss={onDismiss}
      title={dict.whatsNew.title}
      text={dict.whatsNew.subtitle}
      picture={<BrandIcon size={isDesktop ? 64 : 72} />}
      action={
        <SheetAction slot="close" autoFocus>
          {dict.whatsNew.gotIt}
        </SheetAction>
      }
    >
      <WhatsNewHighlights
        highlights={isDesktop ? DESKTOP_HIGHLIGHTS : PHONE_HIGHLIGHTS}
        hasIosIconHint={hasIosIconHint}
      />
    </AnnouncementDialog>
  );
}
