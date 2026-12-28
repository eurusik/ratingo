'use client';

import { useTranslation } from '@/shared/i18n';
import { ConfirmDialog, type ConfirmCopy } from '@/shared/ui';

interface DiscardDialogProps {
  copy?: ConfirmCopy;
  isOpen: boolean;
  onKeep: () => void;
  onDiscard: () => void;
}

export function DiscardDialog({ copy, isOpen, onKeep, onDiscard }: DiscardDialogProps) {
  const { dict } = useTranslation();

  return (
    <ConfirmDialog
      copy={copy ?? dict.settings.profile.discard}
      isOpen={isOpen}
      onKeep={onKeep}
      onConfirm={onDiscard}
    />
  );
}
