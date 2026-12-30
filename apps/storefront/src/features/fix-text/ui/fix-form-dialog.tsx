'use client';

import { useId, type FormEvent, type ReactNode } from 'react';
import { Alert, Button, Form } from '@heroui/react';
import { cn } from '@ratingo/web-core/lib';
import type { TextFixField } from '@/shared/api';
import { DESKTOP_MEDIA_QUERY } from '@/shared/config';
import { interpolate, useTranslation, type Dictionary } from '@/shared/i18n';
import { useGuardedClose, useMediaQuery } from '@/shared/lib';
import {
  ConfirmDialog,
  ResponsiveDialog,
  Reveal,
  SectionError,
  SheetAction,
  type ConfirmCopy,
} from '@/shared/ui';
import { textKindOf, textNameOf } from '../model/fix-target';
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

function PhoneHeader({ title, onCancel }: { title: string; onCancel: () => void }) {
  const { dict } = useTranslation();

  return (
    <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-2">
      <Button
        variant="ghost"
        onPress={onCancel}
        className="-ms-3 min-h-tap min-w-tap justify-self-start"
      >
        {dict.fixText.cancel}
      </Button>
      <span aria-hidden className="truncate text-[17px] font-bold">
        {title}
      </span>
      <span aria-hidden />
    </div>
  );
}

function LostAccessNotice() {
  const { dict } = useTranslation();
  const { title, text } = dict.fixText.lostAccess;

  return (
    <Reveal>
      <Alert status="warning" role="alert">
        <Alert.Indicator />
        <Alert.Content>
          <Alert.Title>{title}</Alert.Title>
          <Alert.Description>{text}</Alert.Description>
        </Alert.Content>
      </Alert>
    </Reveal>
  );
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
    if (form.hasLostAccess) return <LostAccessNotice />;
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
      {form.hasLostAccess ? <LostAccessNotice /> : null}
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
  onClose: () => void;
}

export function FixFormDialog({
  form,
  fields,
  isOpen,
  title,
  preview,
  onSheetSettledOpen,
  onClose,
}: FixFormDialogProps) {
  const { dict } = useTranslation();
  const isDesktop = useMediaQuery(DESKTOP_MEDIA_QUERY);
  const closing = useGuardedClose(form.hasChanges, onClose);
  const formId = useId();
  const hasConflict = form.conflicts.length > 0;
  const hasForm = !hasConflict && (!form.context.isError || form.context.data !== undefined);
  const requestClose = () => {
    if (!form.isPublishing) closing.request();
  };

  return (
    <>
      <ResponsiveDialog
        isOpen={isOpen}
        onOpenChange={(open) => {
          if (!open) requestClose();
        }}
        onSheetSettledOpen={onSheetSettledOpen}
        title={title}
        size="full"
        isHeaderless={!isDesktop}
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
        <div
          className={cn(
            'flex h-full flex-col gap-4.5',
            hasForm ? 'pb-1' : 'pb-[max(1rem,var(--safe-bottom))] md:pb-1',
          )}
        >
          {isDesktop ? null : <PhoneHeader title={title} onCancel={requestClose} />}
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
        </div>
      </ResponsiveDialog>
      <ConfirmDialog
        copy={dict.fixText.leave}
        isOpen={closing.isAsking}
        onKeep={closing.keep}
        onConfirm={closing.discard}
      />
      <ConfirmDialog
        copy={clearCopy(form.cleared, dict)}
        isOpen={form.isAskingToClear}
        onKeep={form.cancelClear}
        onConfirm={form.confirmClear}
      />
    </>
  );
}
