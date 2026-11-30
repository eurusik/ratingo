import { useEffect, useRef } from 'react';
import { Button, Spinner } from '@heroui/react';
import { BRAND_NAME } from '@/shared/config';
import { useTranslation } from '@/shared/i18n';
import { CommandBox } from './command-box';

type Trouble = 'stuck' | 'offline';

function useAnnouncedTitle(title: string) {
  const heading = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    document.title = `${title} · ${BRAND_NAME}`;
    heading.current?.focus();
  }, [title]);

  return heading;
}

export function StartingStatus() {
  const { dict } = useTranslation();
  const heading = useAnnouncedTitle(dict.starting.title);

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center gap-3">
        <Spinner size="lg" aria-hidden />
        <h1 ref={heading} tabIndex={-1} className="text-2xl font-bold outline-none">
          {dict.starting.title}
        </h1>
      </div>
      <p className="text-pretty text-muted">{dict.starting.lead}</p>
      <p className="text-sm text-pretty text-muted">{dict.starting.afterStart}</p>
    </div>
  );
}

export function TroubleStatus({ trouble }: { trouble: Trouble }) {
  const { dict } = useTranslation();
  const copy = {
    stuck: { title: dict.starting.stuckTitle, lead: dict.starting.stuckLead },
    offline: { title: dict.starting.offlineTitle, lead: dict.starting.offlineLead },
  }[trouble];
  const heading = useAnnouncedTitle(copy.title);

  return (
    <div className="flex flex-col gap-4">
      <h1 ref={heading} tabIndex={-1} className="text-2xl font-bold text-balance outline-none">
        {copy.title}
      </h1>
      <p className="text-pretty text-muted">{copy.lead}</p>
      <CommandBox command={dict.code.command} />
      <Button size="lg" fullWidth onPress={() => window.location.reload()}>
        {dict.starting.reload}
      </Button>
    </div>
  );
}
