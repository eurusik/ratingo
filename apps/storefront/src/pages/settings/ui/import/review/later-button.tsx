'use client';

import { Button } from '@heroui/react';
import { useTranslation } from '@/shared/i18n';

interface LaterButtonProps {
  onPress: () => void;
  isDisabled?: boolean;
  isDesktop: boolean;
}

export function LaterButton({ onPress, isDisabled = false, isDesktop }: LaterButtonProps) {
  const { dict } = useTranslation();
  const label = dict.settings.import.review.missing.later;

  if (!isDesktop) {
    return (
      <Button
        variant="ghost"
        onPress={onPress}
        isDisabled={isDisabled}
        className="h-11 w-full rounded-full text-[15px] font-semibold text-accent"
      >
        {label}
      </Button>
    );
  }
  return (
    <div className="flex items-center justify-end border-t border-separator pt-4">
      <Button
        variant="outline"
        onPress={onPress}
        isDisabled={isDisabled}
        className="h-11 rounded-full px-4.5 font-semibold"
      >
        {label}
      </Button>
    </div>
  );
}
