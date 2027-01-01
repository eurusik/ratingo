'use client';

import { cn } from '@ratingo/web-core/lib';
import {
  ConflictActions,
  ConflictHeading,
  TextCard,
  useSiteValueLabel,
  type WrittenField,
} from '@/entities/fix';
import { useTranslation } from '@/shared/i18n';
import type { FixFormState } from '../model/use-fix-form';
import type { FormCopy } from './form-copy';

interface ConflictViewProps<Field extends WrittenField> {
  form: FixFormState<Field>;
  copy: FormCopy<Field>;
  onClose: () => void;
}

export function ConflictView<Field extends WrittenField>({
  form,
  copy,
  onClose,
}: ConflictViewProps<Field>) {
  const { dict } = useTranslation();
  const { titleOf, textOf, mine, none, publishMine, keepSite, editMine, isSideBySide } =
    copy.conflict;
  const siteValueLabel = useSiteValueLabel();
  const { conflicts } = form;

  return (
    <div className="flex h-full flex-col gap-4.5">
      <ConflictHeading title={titleOf(conflicts)} text={textOf(conflicts)} />
      {conflicts.map(({ field, text, value, changedBy }) => (
        <section key={field} className="flex flex-col gap-2.5">
          {conflicts.length > 1 || isSideBySide ? (
            <h4 className="text-[15px] font-bold">{copy.labelOf(field)}</h4>
          ) : null}
          <div className={cn('gap-2.5', isSideBySide ? 'grid grid-cols-2' : 'flex flex-col')}>
            <TextCard
              label={siteValueLabel(changedBy)}
              text={copy.valueOf(field, text)}
              emptyText={none}
            />
            <TextCard
              label={mine}
              tone="accent"
              text={copy.valueOf(field, value || null)}
              emptyText={none}
            />
          </div>
        </section>
      ))}
      <ConflictActions
        publishLabel={publishMine}
        keepLabel={keepSite}
        retryLabel={editMine}
        isPublishing={form.isPublishing}
        error={form.hasFailed ? dict.fixText.failed : null}
        onPublish={form.publishMine}
        onKeepSite={() => form.keepSiteText(onClose)}
        onRetry={form.editMine}
      />
    </div>
  );
}
