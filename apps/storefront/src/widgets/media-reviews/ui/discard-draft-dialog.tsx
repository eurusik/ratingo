'use client';

import { useTranslation } from '@/shared/i18n';
import { ConfirmDialog } from '@/shared/ui';

interface DiscardDraftDialogProps {
  isOpen: boolean;
  onKeep: () => void;
  onDiscard: () => void;
}

export function DiscardDraftDialog({ isOpen, onKeep, onDiscard }: DiscardDraftDialogProps) {
  const { dict } = useTranslation();

  return (
    <ConfirmDialog
      copy={dict.reviews.compose.discard}
      isOpen={isOpen}
      onKeep={onKeep}
      onConfirm={onDiscard}
    />
  );
}
