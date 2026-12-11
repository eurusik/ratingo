'use client';

import { Dropdown, Label, type Key } from '@heroui/react';
import { Ellipsis, Share } from 'lucide-react';
import { HOME_ROUTE, personRoute } from '@/shared/config';
import { interpolate, useTranslation } from '@/shared/i18n';
import { useShareLink } from '@/shared/lib';
import { GlassTopBar, MORE_ICON, SubPageBackLink } from '@/shared/ui';

const SHARE_KEY = 'share';

const PERSON_BACK_FALLBACK = HOME_ROUTE;

interface PersonTopBarProps {
  tmdbId: number;
  slug: string;
  name: string;
}

function ShareMenu({ tmdbId, slug, name, className }: PersonTopBarProps & { className: string }) {
  const { dict } = useTranslation();
  const share = useShareLink();
  const label = interpolate(dict.details.more, { title: name });

  const onAction = (key: Key) => {
    if (key === SHARE_KEY) void share({ href: personRoute(tmdbId, slug), title: name });
  };

  return (
    <Dropdown>
      <Dropdown.Trigger
        aria-label={label}
        className={`items-center justify-center rounded-full text-foreground outline-none focus-visible:outline-2 focus-visible:outline-focus ${className}`}
      >
        <Ellipsis aria-hidden className={MORE_ICON} />
      </Dropdown.Trigger>
      <Dropdown.Popover placement="bottom end" className="min-w-56">
        <Dropdown.Menu aria-label={label} onAction={onAction}>
          <Dropdown.Item id={SHARE_KEY} textValue={dict.details.share}>
            <Share aria-hidden className="size-4.5" />
            <Label>{dict.details.share}</Label>
          </Dropdown.Item>
        </Dropdown.Menu>
      </Dropdown.Popover>
    </Dropdown>
  );
}

export function PersonTopBar(person: PersonTopBarProps) {
  const { dict } = useTranslation();

  return (
    <GlassTopBar
      title={person.name}
      backHref={PERSON_BACK_FALLBACK}
      backLabel={dict.details.back}
      trailing={(buttonClassName) => <ShareMenu {...person} className={buttonClassName} />}
    />
  );
}

export function PersonBackLink() {
  const { dict } = useTranslation();

  return (
    <SubPageBackLink
      title={dict.details.back}
      backHref={PERSON_BACK_FALLBACK}
      backLabel={dict.details.back}
    />
  );
}
