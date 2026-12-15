'use client';

import { Button } from '@heroui/react';
import { useTranslation } from '@/shared/i18n';

export function LaterButton({ onPress, isDesktop }: { onPress: () => void; isDesktop: boolean }) {
  const { dict } = useTranslation();
  return (
    <Button
      variant={isDesktop ? 'outline' : 'ghost'}
      onPress={onPress}
      className={
        isDesktop
          ? 'h-11 self-end rounded-full px-4.5 font-semibold'
          : 'h-11 w-full rounded-full text-[15px] font-semibold text-accent'
      }
    >
      {dict.settings.import.review.missing.later}
    </Button>
  );
}
