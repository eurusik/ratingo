'use client';

import { formatCount, useTranslation } from '@/shared/i18n';
import { formatBirthDate } from '../model/person-dates';
import type { PersonIdentity } from '../model/person-identity';
import { PERSON_IDENTITY_TEXT } from './person-hero-layout';

const SEPARATOR = ' · ';

export function PersonIdentityLine({ identity }: { identity: PersonIdentity }) {
  const { dict, locale } = useTranslation();
  const { group, life } = identity;
  const role = group ? dict.person.groups[group] : undefined;
  const years =
    life.kind === 'deceased'
      ? life.lifespan
      : life.age === undefined
        ? undefined
        : formatCount(life.age, dict.personPage.age, locale);
  const birthday =
    life.kind === 'living' && life.birthday ? formatBirthDate(locale, life.birthday) : undefined;
  const facts = [role, years].filter(Boolean).join(SEPARATOR);

  if (!facts && !birthday) return null;

  return (
    <p
      className={`${PERSON_IDENTITY_TEXT} text-foreground/70 tabular-nums [text-shadow:0_0_12px_color-mix(in_oklab,var(--background)_80%,transparent)]`}
    >
      {facts}
      {birthday ? (
        <span className="hidden md:inline">
          {facts ? SEPARATOR : null}
          {birthday}
        </span>
      ) : null}
    </p>
  );
}
