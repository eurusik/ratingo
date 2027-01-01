'use client';

import { useTranslation } from '@/shared/i18n';
import { ResponsiveDialog } from '@/shared/ui';
import { StillsGrid, type StillsGridProps } from './stills-grid';

interface StillsGridDialogProps extends StillsGridProps {
  isOpen: boolean;
  onOpenChange: (isOpen: boolean) => void;
}

export function StillsGridDialog({ isOpen, onOpenChange, ...grid }: StillsGridDialogProps) {
  const { dict } = useTranslation();

  return (
    <ResponsiveDialog
      isOpen={isOpen}
      onOpenChange={onOpenChange}
      backSteps={1}
      title={dict.details.stills.title}
      size="full"
      isWide
    >
      <StillsGrid {...grid} />
    </ResponsiveDialog>
  );
}
