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
  isCompact?: boolean;
  className?: string;
}

export function RewatchToggle({ media, isCompact = false, className }: RewatchToggleProps) {
  const { dict } = useTranslation();
  const { saved, toggle } = useSaveToggle(media);
  const { wantToRewatch, wantToRewatchShort } = dict.saveToLibrary;

  return (
    <ToggleButton
      isSelected={saved}
      onPress={toggle}
      aria-label={wantToRewatch}
      className={cn(
        'touch-manipulation gap-2 rounded-full font-semibold',
        isCompact ? 'h-12 px-4 text-[15px]' : 'h-13 px-4.5 text-base',
        saved
          ? 'data-[selected=true]:bg-accent-soft data-[selected=true]:text-accent-soft-foreground data-[selected=true]:data-[hovered=true]:bg-accent-soft-hover'
          : HERO_GLASS_BUTTON,
        className,
      )}
    >
      <Repeat aria-hidden className={cn('shrink-0', isCompact ? 'size-4.5' : 'size-5')} />
      {isCompact ? <span className="truncate md:hidden">{wantToRewatchShort}</span> : null}
      <span className={cn('truncate', isCompact && 'max-md:hidden')}>{wantToRewatch}</span>
    </ToggleButton>
  );
}
