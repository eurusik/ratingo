'use client';

import { Languages } from 'lucide-react';
import { useTranslation } from '@/shared/i18n';
import { ClampedText } from '@/shared/ui';
import type { PersonBio as Bio } from '../model/person-identity';
import {
  PERSON_BIO_BLOCK,
  PERSON_BIO_SOURCE_LINE,
  PERSON_BIO_SOURCE_LINK,
} from './person-hero-layout';

function NewTabLink({
  href,
  translate,
  children,
}: {
  href: string;
  translate?: 'no';
  children: string;
}) {
  const { dict } = useTranslation();

  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      translate={translate}
      className={PERSON_BIO_SOURCE_LINK}
    >
      {children}
      <span className="sr-only">{` ${dict.common.opensInNewTab}`}</span>
    </a>
  );
}

function WikipediaCredit({ url }: { url: string }) {
  const { dict } = useTranslation();

  return (
    <p className={PERSON_BIO_SOURCE_LINE}>
      {dict.personPage.bioSource}
      <NewTabLink href={url}>{dict.personPage.wikipedia}</NewTabLink>
      <span aria-hidden>·</span>
      <NewTabLink href={dict.personPage.bioLicenseUrl} translate="no">
        {dict.personPage.bioLicense}
      </NewTabLink>
    </p>
  );
}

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
      {bio.wikipediaUrl ? <WikipediaCredit url={bio.wikipediaUrl} /> : null}
    </div>
  );
}
