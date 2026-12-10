'use client';

import { Languages } from 'lucide-react';
import { useTranslation } from '@/shared/i18n';
import { ClampedText } from '@/shared/ui';
import type { PersonBio as Bio } from '../model/person-identity';

export function PersonBio({ bio }: { bio: Bio }) {
  const { dict } = useTranslation();

  return (
    <div className="flex flex-col gap-2 md:max-w-[62ch]">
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
      />
    </div>
  );
}
