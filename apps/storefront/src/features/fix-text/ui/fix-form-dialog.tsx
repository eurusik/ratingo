'use client';

import { useId, type FormEvent, type ReactNode } from 'react';
import { Form } from '@heroui/react';
import { FixDialog, LostAccessNotice, type WrittenField } from '@/entities/fix';
import { useTranslation } from '@/shared/i18n';
import { ConfirmDialog, Reveal, SectionError, SheetAction } from '@/shared/ui';
import type { FixFormState, InputProblem } from '../model/use-fix-form';
import { ConflictView } from './conflict-view';
import type { FormCopy } from './form-copy';

type FindProblemsInForm = (form: HTMLFormElement) => Partial<Record<WrittenField, InputProblem>>;

interface FixFormViewProps<Field extends WrittenField> {
  id: string;
  form: FixFormState<Field>;
  inputs: ReactNode;
  skeleton: ReactNode;
  findProblemsInForm?: FindProblemsInForm;
}

function FixFormView<Field extends WrittenField>({
  id,
  form,
  inputs,
  skeleton,
  findProblemsInForm,
}: FixFormViewProps<Field>) {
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
    form.submit(findProblemsInForm?.(event.currentTarget));
  };

  return (
    <Form
      id={id}
      onSubmit={submit}
      validationBehavior="aria"
      className="flex flex-1 flex-col gap-4.5 md:min-h-0"
    >
      {context.data ? <Reveal className="flex flex-1 flex-col gap-4.5">{inputs}</Reveal> : skeleton}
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

interface FixFormDialogProps<Field extends WrittenField> extends Omit<
  FixFormViewProps<Field>,
  'id'
> {
  copy: FormCopy<Field>;
  isOpen: boolean;
  title: string;
  preview?: ReactNode;
  onSheetSettledOpen?: () => void;
  onBack?: () => void;
  onClose: () => void;
}

export function FixFormDialog<Field extends WrittenField>({
  form,
  copy,
  inputs,
  skeleton,
  findProblemsInForm,
  isOpen,
  title,
  preview,
  onSheetSettledOpen,
  onBack,
  onClose,
}: FixFormDialogProps<Field>) {
  const { dict } = useTranslation();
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
        leaveCopy={copy.leave}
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
            <ConflictView form={form} copy={copy} onClose={onClose} />
          </Reveal>
        ) : (
          <Reveal key="form" className="flex flex-1 flex-col gap-4.5">
            {preview}
            <FixFormView
              id={formId}
              form={form}
              inputs={inputs}
              skeleton={skeleton}
              findProblemsInForm={findProblemsInForm}
            />
          </Reveal>
        )}
      </FixDialog>
      <ConfirmDialog
        copy={copy.clear(form.cleared)}
        isOpen={form.isAskingToClear}
        backSteps={1}
        onKeep={form.cancelClear}
        onConfirm={form.confirmClear}
      />
    </>
  );
}
