'use client';

import { useId, type FormEvent, type ReactNode } from 'react';
import { Form } from '@heroui/react';
import { FixDialog, LostAccessNotice, textKindOf, textNameOf } from '@/entities/fix';
import type { TextFixField } from '@/shared/api';
import { DESKTOP_MEDIA_QUERY } from '@/shared/config';
import { interpolate, useTranslation, type Dictionary } from '@/shared/i18n';
import { useMediaQuery } from '@/shared/lib';
import { ConfirmDialog, Reveal, SectionError, SheetAction, type ConfirmCopy } from '@/shared/ui';
import type { FixFormState, FixInput } from '../model/use-fix-form';
import { ConflictView } from './conflict-view';
import { FixFields, FixFieldsSkeleton } from './fix-fields';

function clearCopy(cleared: readonly FixInput[], dict: Dictionary): ConfirmCopy {
  const { title, manyTitle, bothTitles, toSource, toNothing, manyText, keep, confirm } =
    dict.fixText.clear;
  const [only, ...others] = cleared;
  if (!only || others.length > 0) {
    const areTitles = cleared.every(({ field }) => textKindOf(field) === 'title');
    return { title: areTitles ? bothTitles : manyTitle, text: manyText, keep, confirm };
  }
  return {
    title: title[textNameOf(only.field)],
    text: only.sourceText
      ? interpolate(toSource, { text: only.sourceText })
      : toNothing[textKindOf(only.field)],
    keep,
    confirm,
  };
}

function FixFormView({
  id,
  form,
  fields,
  isDesktop,
}: {
  id: string;
  form: FixFormState;
  fields: readonly TextFixField[];
  isDesktop: boolean;
}) {
  const { dict } = useTranslation();
  const { context } = form;

  if (context.isError && !context.data) {
    if (form.hasLostAccess) return <LostAccessNotice text={dict.fixText.lostAccess.text} />;
    return (
      <SectionError
        title={dict.fixText.loadFailed}
        onRetry={() => void context.refetch()}
        isRetrying={context.isFetching}
      />
    );
  }

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    form.submit();
  };

  return (
    <Form
      id={id}
      onSubmit={submit}
      validationBehavior="aria"
      className="flex flex-1 flex-col gap-4.5 md:min-h-0"
    >
      {context.data ? (
        <Reveal className="flex flex-1 flex-col gap-4.5">
          <FixFields form={form} autoFocus={isDesktop} />
        </Reveal>
      ) : (
        <FixFieldsSkeleton fields={fields} />
      )}
      {form.hasEpisodeMoved ? (
        <p role="alert" className="text-sm text-danger">
          {dict.fixText.episodeMoved}
        </p>
      ) : null}
      {form.hasLostAccess ? <LostAccessNotice text={dict.fixText.lostAccess.text} /> : null}
      {form.hasFailed && !form.hasLostAccess ? (
        <p role="alert" className="text-sm text-danger">
          {dict.fixText.failed}
        </p>
      ) : null}
    </Form>
  );
}

interface FixFormDialogProps {
  form: FixFormState;
  fields: readonly TextFixField[];
  isOpen: boolean;
  title: string;
  preview?: ReactNode;
  onSheetSettledOpen?: () => void;
  onBack?: () => void;
  onClose: () => void;
}

export function FixFormDialog({
  form,
  fields,
  isOpen,
  title,
  preview,
  onSheetSettledOpen,
  onBack,
  onClose,
}: FixFormDialogProps) {
  const { dict } = useTranslation();
  const isDesktop = useMediaQuery(DESKTOP_MEDIA_QUERY);
  const formId = useId();
  const hasConflict = form.conflicts.length > 0;
  const hasForm = !hasConflict && (!form.context.isError || form.context.data !== undefined);

  return (
    <>
      <FixDialog
        title={title}
        isOpen={isOpen}
        isBusy={form.isPublishing}
        hasUnsaved={form.hasChanges}
        leaveCopy={dict.fixText.leave}
        onSheetSettledOpen={onSheetSettledOpen}
        onBack={onBack}
        onClose={onClose}
        footer={
          hasForm ? (
            <SheetAction
              type="submit"
              form={formId}
              isPending={form.isPublishing}
              isDisabled={!form.hasChanges || form.hasLostAccess}
            >
              {form.isPublishing ? dict.fixText.publishing : dict.fixText.publish}
            </SheetAction>
          ) : null
        }
      >
        {hasConflict ? (
          <Reveal key="conflict" className="flex-1">
            <ConflictView form={form} onClose={onClose} />
          </Reveal>
        ) : (
          <Reveal key="form" className="flex flex-1 flex-col gap-4.5">
            {preview}
            <FixFormView id={formId} form={form} fields={fields} isDesktop={isDesktop} />
          </Reveal>
        )}
      </FixDialog>
      <ConfirmDialog
        copy={clearCopy(form.cleared, dict)}
        isOpen={form.isAskingToClear}
        backSteps={1}
        onKeep={form.cancelClear}
        onConfirm={form.confirmClear}
      />
    </>
  );
}
