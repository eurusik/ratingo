'use client';

import {
  ConflictActions,
  ConflictHeading,
  TextCard,
  textKindOf,
  textNameOf,
  useSiteValueLabel,
} from '@/entities/fix';
import { useTranslation } from '@/shared/i18n';
import type { FixFormState } from '../model/use-fix-form';
import { fieldLabel } from './fix-fields';

export function ConflictView({ form, onClose }: { form: FixFormState; onClose: () => void }) {
  const { dict } = useTranslation();
  const copy = dict.fixText.conflict;
  const siteTextLabel = useSiteValueLabel();
  const [first, ...others] = form.conflicts;
  if (!first) return null;
  const hasManyTexts = others.length > 0;
  const manyTitle = form.conflicts.every(({ field }) => textKindOf(field) === 'title')
    ? copy.bothTitles
    : copy.manyTitle;

  return (
    <div className="flex h-full flex-col gap-4.5">
      <ConflictHeading
        title={hasManyTexts ? manyTitle : copy.title[textNameOf(first.field)]}
        text={copy.text}
      />
      {form.conflicts.map((input) => (
        <section key={input.field} className="flex flex-col gap-2.5">
          {hasManyTexts ? (
            <h4 className="text-[15px] font-bold">{fieldLabel(input.field, dict)}</h4>
          ) : null}
          <TextCard
            label={siteTextLabel(input.changedBy)}
            text={input.text}
            emptyText={copy.noText}
          />
          <TextCard label={copy.mine} tone="accent" text={input.value} emptyText={copy.noText} />
        </section>
      ))}
      <ConflictActions
        retryLabel={copy.editMine}
        isPublishing={form.isPublishing}
        error={form.hasFailed ? dict.fixText.failed : null}
        onPublish={form.publishMine}
        onKeepSite={() => form.keepSiteText(onClose)}
        onRetry={form.editMine}
      />
    </div>
  );
}
