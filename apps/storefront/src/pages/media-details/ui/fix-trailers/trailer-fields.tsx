'use client';

import type { ReactNode } from 'react';
import { Button, Description, FieldError, Input, Label, Skeleton, TextField } from '@heroui/react';
import { FixRules, TrailerVideo } from '@/entities/fix';
import { useTranslation, type Dictionary } from '@/shared/i18n';
import { Reveal } from '@/shared/ui';
import {
  MAX_TRAILER_NAME_LENGTH,
  type TrailerForm,
} from '@/pages/media-details/model/fix-trailers/use-trailer-form';
import { RETURN_FOCUS } from '../fix-steps/step-screen';

const LABEL = 'text-[15px] font-semibold';

const INPUT = 'min-h-12 text-base sm:text-base';

const HINT = 'text-[13px] leading-snug text-muted';

const VIDEO_SIZES = '(min-width: 768px) 28rem, 100vw';

function linkErrorOf({ lookup }: TrailerForm, dict: Dictionary): string | null {
  const { problems, alreadyShown, alreadyHidden } = dict.fixTrailer.link;
  if (lookup.problem) return problems[lookup.problem];
  if (lookup.found?.status === 'shown') return alreadyShown;
  return lookup.found?.status === 'hidden' ? alreadyHidden : null;
}

export function LinkField({ form, hasFocus }: { form: TrailerForm; hasFocus: boolean }) {
  const { dict } = useTranslation();
  const copy = dict.fixTrailer.link;
  const error = linkErrorOf(form, dict);

  return (
    <TextField
      name="link"
      type="url"
      value={form.link}
      onChange={form.changeLink}
      isInvalid={error !== null}
      isReadOnly={form.isPublishing}
      fullWidth
      className="gap-2"
    >
      <span className="flex items-center justify-between gap-3">
        <Label className={LABEL}>{copy.label}</Label>
        <FixRules topic="trailer" />
      </span>
      <Input
        variant="secondary"
        autoComplete="off"
        inputMode="url"
        placeholder="https://youtu.be/…"
        {...(hasFocus ? RETURN_FOCUS : {})}
        className={INPUT}
      />
      {error ? null : <Description className={HINT}>{copy.hint}</Description>}
      <FieldError>
        <span role="alert">{error}</span>
      </FieldError>
    </TextField>
  );
}

export function LookupState({ form: { lookup } }: { form: TrailerForm }) {
  const { dict } = useTranslation();

  if (lookup.isChecking) {
    return (
      <div role="status" aria-label={dict.common.loading} className="flex flex-col gap-4.5">
        <Skeleton className="aspect-video w-full rounded-[14px]" />
        <Skeleton className="h-5 w-3/5 rounded-full" />
      </div>
    );
  }
  if (!lookup.hasFailed) return null;
  return (
    <Reveal className="flex flex-col items-start gap-3">
      <p role="alert" className="text-sm text-danger">
        {dict.fixTrailer.link.failed}
      </p>
      <Button variant="secondary" onPress={lookup.checkAgain} className="min-h-tap font-semibold">
        {dict.common.retry}
      </Button>
    </Reveal>
  );
}

interface TrailerFieldsProps {
  form: TrailerForm;
  children: ReactNode;
}

export function TrailerFields({ form, children }: TrailerFieldsProps) {
  const { dict } = useTranslation();
  const copy = dict.fixTrailer.name;
  const { video, problem } = form;
  if (!video) return null;
  const error =
    problem === 'empty' || problem === 'too_long' ? dict.fixText.problems[problem] : null;

  return (
    <Reveal className="flex flex-col gap-4.5">
      <TrailerVideo key={video.key} videoKey={video.key} name={form.name} sizes={VIDEO_SIZES} />
      <TextField
        name="name"
        value={form.name}
        onChange={form.changeName}
        maxLength={Math.max(MAX_TRAILER_NAME_LENGTH, video.name.length)}
        isInvalid={error !== null}
        isReadOnly={form.isPublishing}
        fullWidth
        className="gap-2"
      >
        <Label className={LABEL}>{copy.label}</Label>
        <Input variant="secondary" autoComplete="off" className={INPUT} />
        {error ? null : <Description className={HINT}>{copy.hint}</Description>}
        <FieldError>
          <span role="alert">{error}</span>
        </FieldError>
      </TextField>
      {children}
    </Reveal>
  );
}
