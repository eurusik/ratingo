'use client';

import { RoleMark, type TeamRole } from '@/entities/team-role';
import { interpolate, useTranslation, type Dictionary } from '@/shared/i18n';
import { AnnouncementDialog, Mascot, SheetAction } from '@/shared/ui';
import type { WelcomeContent } from '../model/welcome-dialog-state';
import { ModeratorAbilities } from './moderator-abilities';

const WELCOMED_ROLE: TeamRole = 'moderator';

function headingOf(content: WelcomeContent, copy: Dictionary['moderatorWelcome']) {
  if (content.kind === 'help') return copy.help;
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
        <SheetAction autoFocus onPress={onShowStart}>
          {copy.showStart}
        </SheetAction>
      }
    >
      <ModeratorAbilities />
    </AnnouncementDialog>
  );
}
