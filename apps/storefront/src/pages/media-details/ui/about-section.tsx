'use client';

import type { MediaType } from '@/shared/api';
import { useTranslation } from '@/shared/i18n';
import { ClampedText } from '@/shared/ui';
import { DetailsSection } from './details-section';

export function AboutSection({ type, overview }: { type: MediaType; overview: string }) {
  const { dict } = useTranslation();

  return (
    <DetailsSection id="details-about" title={dict.details.about[type]}>
      <ClampedText
        id="details-overview"
        text={overview}
        moreLabel={dict.details.about.more}
        lessLabel={dict.details.about.less}
      />
    </DetailsSection>
  );
}
