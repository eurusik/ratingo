'use client';

import { useId, useRef, useState, type FormEvent, type RefObject } from 'react';
import { FieldError, Form, Input, Label, Radio, RadioGroup, TextField } from '@heroui/react';
import {
  TextCard,
  isDetailField,
  isPictureField,
  isStillField,
  isTextField,
  isTrailerField,
  pictureKindOf,
} from '@/entities/fix';
import type { FixReason, RevisionDetails, RevisionReason } from '@/shared/api';
import { interpolate, useTranslation, type Dictionary } from '@/shared/i18n';
import { formatMoment, useClientNow } from '@/shared/lib';
import { ResponsiveDialog, SheetAction } from '@/shared/ui';
import {
  emptyTextOf,
  fieldNameOf,
  isWrittenField,
  reasonLabel,
  revisionAuthor,
  revisionSummary,
  shownText,
  type KnownField,
} from '../model/revision-texts';
import { trailerRevertOf } from '../model/trailer-changes';
import { PictureLine } from './change-pictures';
import { StillLine } from './change-still';
import { TrailerLine } from './change-trailer';

const MAX_NOTE_LENGTH = 500;

interface ReasonFieldsProps {
  label: string;
  field: KnownField;
  reasons: readonly FixReason[];
  fieldsRef: RefObject<HTMLDivElement | null>;
  code: FixReason | null;
  note: string;
  hasTriedToSend: boolean;
  onCodeChange: (code: FixReason) => void;
  onNoteChange: (note: string) => void;
}

function ReasonFields({
  label,
  field,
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
        {label}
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
              {reasonLabel(reason, field, dict.moderation)}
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
  const { dict, locale } = useTranslation();
  const { revert, change } = dict.moderation;

  if (isStillField(field)) {
    const { still } = details;
    const willBeHidden = still?.kind === 'returned';
    return still ? (
      <StillLine
        label={willBeHidden ? revert.trailer.disappears : revert.returns}
        tone={willBeHidden ? undefined : 'accent'}
        still={still}
        name={change.still.name}
      />
    ) : null;
  }
  if (isTrailerField(field)) {
    const { isRemoval, trailer } = trailerRevertOf(details);
    return trailer ? (
      <TrailerLine
        label={isRemoval ? revert.trailer.disappears : revert.returns}
        tone={isRemoval ? undefined : 'accent'}
        videoKey={trailer.key}
        text={trailer.name}
      />
    ) : null;
  }
  return isPictureField(field) ? (
    <PictureLine
      label={revert.returns}
      tone="accent"
      field={field}
      picture={details.restoredPicture}
    />
  ) : (
    <TextCard
      label={revert.returns}
      tone="accent"
      text={shownText(field, details.textBefore, dict, locale)}
      emptyText={emptyTextOf(field, dict)}
    />
  );
}

function laterTextOf(
  field: KnownField,
  copy: Dictionary['moderation']['revert']['laterText'],
): string {
  if (isTrailerField(field)) return copy.trailer;
  if (isDetailField(field) || isStillField(field)) return copy.value;
  return isPictureField(field) ? copy[pictureKindOf(field)] : copy.text;
}

function LaterChanges({ details, field }: ValuesProps) {
  const { dict, locale } = useTranslation();
  const now = useClientNow();
  const { revert } = dict.moderation;

  return (
    <div className="flex flex-col gap-2.5">
      <p className="text-[15px] text-muted">{laterTextOf(field, revert.laterText)}</p>
      <ReturnedValue details={details} field={field} />
      {[details, ...details.laterChanges].map((later) => {
        const label = interpolate(revert.removes, {
          author: revisionAuthor(later, dict.moderation),
          time: formatMoment(later.createdAt, now, locale),
        });
        const { still, trailer } = later;
        if (still) {
          return (
            <StillLine
              key={later.id}
              label={label}
              still={still}
              name={revisionSummary(later, dict, locale)}
            />
          );
        }
        if (trailer) {
          return (
            <TrailerLine
              key={later.id}
              label={label}
              videoKey={trailer.key}
              text={revisionSummary(later, dict, locale)}
            />
          );
        }
        if (!isWrittenField(field) && !isPictureField(field)) return null;
        return isPictureField(field) ? (
          <PictureLine key={later.id} label={label} field={field} picture={later.pictureAfter} />
        ) : (
          <TextCard
            key={later.id}
            label={label}
            text={shownText(field, later.textAfter, dict, locale)}
            emptyText={emptyTextOf(field, dict)}
          />
        );
      })}
    </div>
  );
}

interface RevertCopy {
  title: string;
  confirm: string;
  reasonLabel: string;
}

function revertCopyOf(
  details: RevisionDetails,
  field: KnownField,
  { revert }: Dictionary['moderation'],
): RevertCopy {
  const { title, confirm, reasonLabel: why, trailer, still } = revert;
  const laterCount = details.laterChanges.length;
  const usual = { confirm, reasonLabel: why };
  if (laterCount === 1) return { ...usual, title: revert.oneLaterTitle };
  if (laterCount > 1) {
    return { ...usual, title: interpolate(revert.laterTitle, { count: laterCount }) };
  }
  if (isTrailerField(field)) {
    return trailerRevertOf(details).isRemoval
      ? {
          title: trailer.removeTitle,
          confirm: trailer.removeConfirm,
          reasonLabel: trailer.removeReasonLabel,
        }
      : { ...usual, title: title.trailer };
  }
  if (isStillField(field)) {
    return details.still?.kind === 'returned'
      ? { title: still.hideTitle, confirm: still.hideConfirm, reasonLabel: still.hideReasonLabel }
      : { ...usual, title: title.still };
  }
  if (isDetailField(field)) return { ...usual, title: title.detail };
  return { ...usual, title: title[fieldNameOf(field)] };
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
  const { keep } = dict.moderation.revert;
  const copy = revertCopyOf(details, field, dict.moderation);
  const formId = useId();
  const reasonFields = useRef<HTMLDivElement>(null);
  const [code, setCode] = useState<FixReason | null>(null);
  const [note, setNote] = useState('');
  const [hasTriedToSend, setHasTriedToSend] = useState(false);
  const laterCount = details.laterChanges.length;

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
      title={copy.title}
      footer={
        <div className="flex w-full flex-col gap-2">
          <SheetAction type="submit" form={formId} isPending={isPending}>
            {copy.confirm}
          </SheetAction>
          <SheetAction variant="ghost" isDisabled={isPending} onPress={onClose}>
            {keep}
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
        {laterCount === 0 && !isTextField(field) ? (
          <ReturnedValue details={details} field={field} />
        ) : null}
        {details.needsReason ? (
          <ReasonFields
            label={copy.reasonLabel}
            field={field}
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
