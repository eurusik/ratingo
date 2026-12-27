'use client';

import { ToggleButton } from '@heroui/react';
import { Repeat } from 'lucide-react';
import { cn } from '@ratingo/web-core/lib';
import { useSaveToggle } from '@/features/save-to-library';
import { useTranslation } from '@/shared/i18n';
import type { ActionMedia } from '../model/action-media';
import { HERO_GLASS_BUTTON } from './hero-glass';

interface RewatchToggleProps {
  media: ActionMedia;
  className?: string;
}

export function RewatchToggle({ media, className }: RewatchToggleProps) {
  const { dict } = useTranslation();
  const { saved, toggle } = useSaveToggle(media);

  return (
    <ToggleButton
      isSelected={saved}
      onPress={toggle}
      className={cn(
        'h-13 touch-manipulation gap-2 rounded-full px-4.5 text-base font-semibold',
        saved
          ? 'data-[selected=true]:bg-accent-soft data-[selected=true]:text-accent-soft-foreground'
          : HERO_GLASS_BUTTON,
        className,
      )}
    >
      <Repeat aria-hidden className="size-5 shrink-0" />
      <span className="truncate">{dict.saveToLibrary.wantToRewatch}</span>
    </ToggleButton>
  );
}
