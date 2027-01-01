'use client';

import type { FixableText } from '@/shared/api';
import { interpolate, useTranslation } from '@/shared/i18n';
import { formatMoment, useClientNow } from '@/shared/lib';
import { SheetAction } from '@/shared/ui';

export function useSiteValueLabel(): (changedBy: FixableText['changedBy']) => string {
  const { dict, locale } = useTranslation();
  const now = useClientNow();
  const copy = dict.fixText.conflict;

  return (changedBy) => {
    if (!changedBy) return copy.onSite;
    const time = formatMoment(changedBy.changedAt, now, locale);
    return changedBy.username
      ? interpolate(copy.onSiteBy, { author: changedBy.username, time })
      : interpolate(copy.onSiteAt, { time });
  };
}

export function ConflictHeading({ title, text }: { title: string; text: string }) {
  return (
    <div role="alert" className="flex flex-col gap-1">
      <h3 className="text-[22px] leading-tight font-extrabold tracking-tight">{title}</h3>
      <p className="text-[15px] text-muted">{text}</p>
    </div>
  );
}

interface ConflictActionsProps {
  publishLabel?: string;
  keepLabel?: string;
  retryLabel: string;
  isPublishing: boolean;
  isDisabled?: boolean;
  error: string | null;
  onPublish: () => void;
  onKeepSite: () => void;
  onRetry: () => void;
}

export function ConflictActions({
  publishLabel,
  keepLabel,
  retryLabel,
  isPublishing,
  isDisabled = false,
  error,
  onPublish,
  onKeepSite,
  onRetry,
}: ConflictActionsProps) {
  const { dict } = useTranslation();
  const copy = dict.fixText.conflict;

  return (
    <div className="mt-auto flex flex-col gap-2 pt-1">
      {error ? (
        <p role="alert" className="text-sm text-danger">
          {error}
        </p>
      ) : null}
      <SheetAction onPress={onPublish} isPending={isPublishing} isDisabled={isDisabled}>
        {isPublishing ? dict.fixText.publishing : (publishLabel ?? copy.publishMine)}
      </SheetAction>
      <SheetAction
        variant="secondary"
        className="text-foreground"
        isDisabled={isPublishing}
        onPress={onKeepSite}
      >
        {keepLabel ?? copy.keepSite}
      </SheetAction>
      <SheetAction variant="ghost" isDisabled={isPublishing} onPress={onRetry}>
        {retryLabel}
      </SheetAction>
    </div>
  );
}
