'use client';

import { usePublishedValue } from '@/entities/fix';
import type { MediaType } from '@/shared/api';
import { useTranslation } from '@/shared/i18n';
import { ClampedText } from '@/shared/ui';
import { DetailsSection } from './details-section';

interface AboutSectionProps {
  media: { mediaItemId: string; type: MediaType };
  tagline?: string;
  overview?: string;
}

export function AboutSection({ media, tagline: pageTagline, overview }: AboutSectionProps) {
  const { dict } = useTranslation();
  const tagline = usePublishedValue(media, 'media.tagline', pageTagline);
  const text = usePublishedValue(media, 'media.overview', overview);
  if (!text && !tagline) return null;

  return (
    <DetailsSection id="details-about" title={dict.details.about[media.type]}>
      {tagline ? (
        <p className="text-[15px] leading-snug text-muted md:text-base">{tagline}</p>
      ) : null}
      {text ? (
        <ClampedText
          id="details-overview"
          text={text}
          moreLabel={dict.details.about.more}
          lessLabel={dict.details.about.less}
        />
      ) : null}
    </DetailsSection>
  );
}
