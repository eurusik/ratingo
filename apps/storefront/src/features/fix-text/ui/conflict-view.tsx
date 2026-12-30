'use client';

import { useTranslation, interpolate } from '@/shared/i18n';
import { formatMoment, useClientNow } from '@/shared/lib';
import { SheetAction } from '@/shared/ui';
import { textKindOf, textNameOf } from '../model/fix-target';
import type { FixFormState, FixInput } from '../model/use-fix-form';
import { fieldLabel } from './fix-fields';
import { TextCard } from './text-card';

function useSiteTextLabel(): (input: FixInput) => string {
  const { dict, locale } = useTranslation();
  const now = useClientNow();
  const copy = dict.fixText.conflict;

  return ({ changedBy }) => {
    if (!changedBy) return copy.onSite;
    const time = formatMoment(changedBy.changedAt, now, locale);
    return changedBy.username
      ? interpolate(copy.onSiteBy, { author: changedBy.username, time })
      : interpolate(copy.onSiteAt, { time });
  };
}

export function ConflictView({ form, onClose }: { form: FixFormState; onClose: () => void }) {
  const { dict } = useTranslation();
  const copy = dict.fixText.conflict;
  const siteTextLabel = useSiteTextLabel();
  const [first, ...others] = form.conflicts;
  if (!first) return null;
  const hasManyTexts = others.length > 0;
  const manyTitle = form.conflicts.every(({ field }) => textKindOf(field) === 'title')
    ? copy.bothTitles
    : copy.manyTitle;

  return (
    <div className="flex h-full flex-col gap-4.5">
      <div role="alert" className="flex flex-col gap-1">
        <h3 className="text-[22px] leading-tight font-extrabold tracking-tight">
          {hasManyTexts ? manyTitle : copy.title[textNameOf(first.field)]}
        </h3>
        <p className="text-[15px] text-muted">{copy.text}</p>
      </div>
      {form.conflicts.map((input) => (
        <section key={input.field} className="flex flex-col gap-2.5">
          {hasManyTexts ? (
            <h4 className="text-[15px] font-bold">{fieldLabel(input.field, dict)}</h4>
          ) : null}
          <TextCard label={siteTextLabel(input)} text={input.text} emptyText={copy.noText} />
          <TextCard label={copy.mine} tone="accent" text={input.value} emptyText={copy.noText} />
        </section>
      ))}
      <div className="mt-auto flex flex-col gap-2 pt-1">
        {form.hasFailed ? (
          <p role="alert" className="text-sm text-danger">
            {dict.fixText.failed}
          </p>
        ) : null}
        <SheetAction onPress={form.publishMine} isPending={form.isPublishing}>
          {form.isPublishing ? dict.fixText.publishing : copy.publishMine}
        </SheetAction>
        <SheetAction
          variant="secondary"
          className="text-foreground"
          isDisabled={form.isPublishing}
          onPress={() => form.keepSiteText(onClose)}
        >
          {copy.keepSite}
        </SheetAction>
        <SheetAction variant="ghost" isDisabled={form.isPublishing} onPress={form.editMine}>
          {copy.editMine}
        </SheetAction>
      </div>
    </div>
  );
}
