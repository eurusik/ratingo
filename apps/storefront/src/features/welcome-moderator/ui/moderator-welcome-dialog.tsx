'use client';

import { RoleMark, type TeamRole } from '@/entities/team-role';
import { interpolate, useTranslation, type Dictionary } from '@/shared/i18n';
import { AnnouncementDialog, Mascot, SheetAction } from '@/shared/ui';
import type { WelcomeContent } from '../model/welcome-dialog-state';
import { ModerationNews } from './moderation-news';
import { ModeratorAbilities } from './moderator-abilities';

const WELCOMED_ROLE: TeamRole = 'moderator';

function headingOf(content: WelcomeContent, copy: Dictionary['moderatorWelcome']) {
  if (content.kind !== 'greeting') return copy[content.kind];
  const { title, text, textWithoutName } = copy.greeting;
  return {
    title,
    text: content.grantedBy ? interpolate(text, { name: content.grantedBy }) : textWithoutName,
  };
}

interface ModeratorWelcomeDialogProps {
  content: WelcomeContent;
  isOpen: boolean;
  onDismiss: () => void;
  onShowStart: () => void;
}

export function ModeratorWelcomeDialog({
  content,
  isOpen,
  onDismiss,
  onShowStart,
}: ModeratorWelcomeDialogProps) {
  const { dict } = useTranslation();
  const copy = dict.moderatorWelcome;
  const isNews = content.kind === 'news';

  return (
    <AnnouncementDialog
      {...headingOf(content, copy)}
      isOpen={isOpen}
      onDismiss={onDismiss}
      hasCloseOnPhone
      picture={
        <span className="relative inline-flex w-32 shrink-0">
          <Mascot pose="joy" />
          <RoleMark role={WELCOMED_ROLE} size="xl" />
        </span>
      }
      action={
        <SheetAction onPress={isNews ? onDismiss : onShowStart}>
          {isNews ? copy.news.gotIt : copy.showStart}
        </SheetAction>
      }
    >
      {isNews ? <ModerationNews /> : <ModeratorAbilities />}
    </AnnouncementDialog>
  );
}
