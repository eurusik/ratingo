'use client';

import { HeroBanner } from '@/widgets/hero-banner';
import { SaveButton } from '@/features/save-to-library';
import { useTranslation } from '@/shared/i18n';
import type { HeroMedia } from '../model/home-feed';
import { trackHomeOpen } from '../model/track-home-open';

export function LeadBanner({ hero }: { hero: HeroMedia }) {
  const { dict } = useTranslation();

  return (
    <HeroBanner
      hero={hero}
      label={dict.home.leadBadge}
      action={<SaveButton media={hero} tone="overlay" />}
      onOpen={() => trackHomeOpen({ origin: 'home_hero', mediaType: hero.type, position: 1 })}
    />
  );
}
