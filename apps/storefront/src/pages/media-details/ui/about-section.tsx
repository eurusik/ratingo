'use client';

import { usePublishedText } from '@/features/fix-text';
import type { MediaType } from '@/shared/api';
import { useTranslation } from '@/shared/i18n';
import { ClampedText } from '@/shared/ui';
import { DetailsSection } from './details-section';

interface AboutSectionProps {
  media: { mediaItemId: string; type: MediaType };
  overview?: string;
}

export function AboutSection({ media, overview }: AboutSectionProps) {
  const { dict } = useTranslation();
  const text = usePublishedText(media, 'media.overview', overview);
  if (!text) return null;

  return (
    <DetailsSection id="details-about" title={dict.details.about[media.type]}>
      <ClampedText
        id="details-overview"
        text={text}
        moreLabel={dict.details.about.more}
        lessLabel={dict.details.about.less}
      />
    </DetailsSection>
  );
}
