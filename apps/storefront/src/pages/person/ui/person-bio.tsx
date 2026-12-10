'use client';

import { Languages } from 'lucide-react';
import { useTranslation } from '@/shared/i18n';
import { ClampedText } from '@/shared/ui';
import type { PersonBio as Bio } from '../model/person-identity';
import { PERSON_BIO_BLOCK } from './person-hero-layout';

export function PersonBio({ bio }: { bio: Bio }) {
  const { dict } = useTranslation();

  return (
    <div className={PERSON_BIO_BLOCK}>
      {bio.foreignLanguage ? (
        <p className="flex items-center gap-1.5 text-[13px] text-muted">
          <Languages aria-hidden className="size-4 shrink-0" />
          {dict.personPage.notUkrainian}
        </p>
      ) : null}
      <ClampedText
        id="person-bio"
        text={bio.text}
        lang={bio.foreignLanguage}
        moreLabel={dict.details.about.more}
        lessLabel={dict.details.about.less}
        clamp="everywhere"
      />
    </div>
  );
}
