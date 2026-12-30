'use client';

import { useId, useRef, useState, type FormEvent, type RefObject } from 'react';
import { FieldError, Form, Input, Label, Radio, RadioGroup, TextField } from '@heroui/react';
import { TextCard, isPictureField, pictureKindOf } from '@/entities/fix';
import type { FixReason, RevisionDetails, RevisionReason } from '@/shared/api';
import { interpolate, useTranslation } from '@/shared/i18n';
import { formatMoment, useClientNow } from '@/shared/lib';
import { ResponsiveDialog, SheetAction } from '@/shared/ui';
import { fieldNameOf, revisionAuthor, type KnownField } from '../model/revision-texts';
import { PictureLine } from './change-pictures';

const MAX_NOTE_LENGTH = 500;

interface ReasonFieldsProps {
  reasons: readonly FixReason[];
  fieldsRef: RefObject<HTMLDivElement | null>;
  code: FixReason | null;
  note: string;
  hasTriedToSend: boolean;
  onCodeChange: (code: FixReason) => void;
  onNoteChange: (note: string) => void;
}

function ReasonFields({
  reasons,
  fieldsRef,
  code,
  note,
  hasTriedToSend,
  onCodeChange,
  onNoteChange,
}: ReasonFieldsProps) {
  const { dict } = useTranslation();
  const copy = dict.moderation.revert;
  const labelId = useId();
  const errorId = useId();
  const isReasonMissing = hasTriedToSend && code === null;

  return (
    <div ref={fieldsRef} className="flex flex-col gap-3">
      <h3 id={labelId} className="text-[15px] font-bold">
        {copy.reasonLabel}
      </h3>
      {isReasonMissing ? (
        <p id={errorId} role="alert" className="text-sm text-danger">
          {copy.pickReason}
        </p>
      ) : null}
      <RadioGroup
        aria-labelledby={labelId}
        aria-describedby={isReasonMissing ? errorId : undefined}
        name="reason"
        value={code}
        isInvalid={isReasonMissing}
        onChange={(value) => {
          const picked = reasons.find((reason) => reason === value);
          if (picked) onCodeChange(picked);
        }}
        className="gap-0 overflow-hidden rounded-2xl bg-surface-secondary"
      >
        {reasons.map((reason) => (
          <Radio
            key={reason}
            value={reason}
            className="mt-0! border-t border-separator first:border-t-0"
          >
            <Radio.Content className="min-h-12.5 w-full flex-row-reverse justify-between px-3.5 text-[15px]">
              <Radio.Control className="size-5.5 border-2 border-muted in-data-selected:border-transparent">
                <Radio.Indicator />
              </Radio.Control>
              {copy.reasons[reason]}
            </Radio.Content>
          </Radio>
        ))}
      </RadioGroup>
      {code === null ? null : (
        <TextField
          name="note"
          value={note}
          onChange={onNoteChange}
          maxLength={MAX_NOTE_LENGTH}
          isInvalid={hasTriedToSend && code === 'other' && !note.trim()}
          fullWidth
        >
          <Label>{copy.noteLabel}</Label>
          <Input
            variant="secondary"
            autoComplete="off"
            className="min-h-12 text-base sm:text-base"
          />
          <FieldError>{copy.noteRequired}</FieldError>
        </TextField>
      )}
    </div>
  );
}

interface ValuesProps {
  details: RevisionDetails;
  field: KnownField;
}

function ReturnedValue({ details, field }: ValuesProps) {
  const { revert, change } = useTranslation().dict.moderation;

  return isPictureField(field) ? (
    <PictureLine
      label={revert.returns}
      tone="accent"
      kind={pictureKindOf(field)}
      picture={details.restoredPicture}
    />
  ) : (
    <TextCard
      label={revert.returns}
      tone="accent"
      text={details.textBefore}
      emptyText={change.noText}
    />
  );
}

function LaterChanges({ details, field }: ValuesProps) {
  const { dict, locale } = useTranslation();
  const now = useClientNow();
  const { revert, change } = dict.moderation;
  const laterText = isPictureField(field)
    ? revert.laterText[pictureKindOf(field)]
    : revert.laterText.text;

  return (
    <div className="flex flex-col gap-2.5">
      <p className="text-[15px] text-muted">{laterText}</p>
      <ReturnedValue details={details} field={field} />
      {[details, ...details.laterChanges].map((later) => {
        const label = interpolate(revert.removes, {
          author: revisionAuthor(later, dict.moderation),
          time: formatMoment(later.createdAt, now, locale),
        });
        return isPictureField(field) ? (
          <PictureLine
            key={later.id}
            label={label}
            kind={pictureKindOf(field)}
            picture={later.pictureAfter}
          />
        ) : (
          <TextCard key={later.id} label={label} text={later.textAfter} emptyText={change.noText} />
        );
      })}
    </div>
  );
}

function missingReasonField(code: FixReason | null, note: string): string | null {
  if (code === null) return 'input[type="radio"]';
  return code === 'other' && !note ? 'input[name="note"]' : null;
}

interface RevertDialogProps {
  details: RevisionDetails;
  field: KnownField;
  isOpen: boolean;
  isPending: boolean;
  onConfirm: (reason?: RevisionReason) => void;
  onClose: () => void;
}

export function RevertDialog({
  details,
  field,
  isOpen,
  isPending,
  onConfirm,
  onClose,
}: RevertDialogProps) {
  const { dict } = useTranslation();
  const copy = dict.moderation.revert;
  const formId = useId();
  const reasonFields = useRef<HTMLDivElement>(null);
  const [code, setCode] = useState<FixReason | null>(null);
  const [note, setNote] = useState('');
  const [hasTriedToSend, setHasTriedToSend] = useState(false);
  const laterCount = details.laterChanges.length;
  const laterTitle =
    laterCount === 1 ? copy.oneLaterTitle : interpolate(copy.laterTitle, { count: laterCount });
  const title = laterCount > 0 ? laterTitle : copy.title[fieldNameOf(field)];

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!details.needsReason) return onConfirm();
    setHasTriedToSend(true);
    const words = note.trim();
    const missingField = missingReasonField(code, words);
    if (missingField) {
      reasonFields.current?.querySelector<HTMLInputElement>(missingField)?.focus();
      return undefined;
    }
    return onConfirm({ code, note: words || null });
  };

  return (
    <ResponsiveDialog
      isOpen={isOpen}
      onOpenChange={(open) => {
        if (!open && !isPending) onClose();
      }}
      title={title}
      footer={
        <div className="flex w-full flex-col gap-2">
          <SheetAction type="submit" form={formId} isPending={isPending}>
            {copy.confirm}
          </SheetAction>
          <SheetAction variant="ghost" isDisabled={isPending} onPress={onClose}>
            {copy.keep}
          </SheetAction>
        </div>
      }
    >
      <Form
        id={formId}
        onSubmit={submit}
        validationBehavior="aria"
        className="flex flex-col gap-4.5"
      >
        {laterCount > 0 ? <LaterChanges details={details} field={field} /> : null}
        {laterCount === 0 && isPictureField(field) ? (
          <ReturnedValue details={details} field={field} />
        ) : null}
        {details.needsReason ? (
          <ReasonFields
            reasons={details.allowedReasons}
            fieldsRef={reasonFields}
            code={code}
            note={note}
            hasTriedToSend={hasTriedToSend}
            onCodeChange={setCode}
            onNoteChange={setNote}
          />
        ) : null}
      </Form>
    </ResponsiveDialog>
  );
}
