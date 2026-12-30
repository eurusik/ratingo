'use client';

import { useState, type ReactNode } from 'react';
import { Button, Skeleton } from '@heroui/react';
import { ChevronRight } from 'lucide-react';
import { cn } from '@ratingo/web-core/lib';
import type { FixContext, TextFixField } from '@/shared/api';
import { titleChangesRoute } from '@/shared/config';
import { useTranslation, type Locale } from '@/shared/i18n';
import { isUnreadableTitle, secondaryTitle, showUndoToast, useContentReveal } from '@/shared/lib';
import { ForwardLink, ResponsiveDialog, ROW_HOVER, SectionError } from '@/shared/ui';
import { siteTextOf, type FixPlace } from '../model/fix-target';
import { useFixForm, type FixFormState, type PublishedFix } from '../model/use-fix-form';
import { useUndoPublished } from '../model/use-undo-published';
import { fieldLabel } from './fix-fields';
import { FixFormDialog } from './fix-form-dialog';

const UNDO_TIMEOUT_MS = 8000;
const PICKED_FIELDS = ['media.title', 'media.overview'] as const satisfies TextFixField[];

type PickedField = (typeof PICKED_FIELDS)[number];

function fieldsToFix(picked: PickedField, context: FixContext, locale: Locale): TextFixField[] {
  if (picked !== 'media.title') return [picked];
  const isEnglishShown = isUnreadableTitle(siteTextOf(context, 'media.originalTitle'), locale);
  return [picked, isEnglishShown ? 'media.englishTitle' : 'media.originalTitle'];
}

function shownTextOf(picked: PickedField, context: FixContext, locale: Locale) {
  const text = siteTextOf(context, picked);
  if (picked !== 'media.title' || !text) return text;
  const second = secondaryTitle(
    {
      title: text,
      originalTitle: siteTextOf(context, 'media.originalTitle'),
      englishTitle: siteTextOf(context, 'media.englishTitle'),
    },
    locale,
  );
  return second ? `${text}, ${second.text}` : text;
}

function PickText({ children }: { children: string }) {
  const ref = useContentReveal<HTMLSpanElement>();
  return (
    <span ref={ref} className="truncate text-sm text-muted">
      {children}
    </span>
  );
}

const PICK_ROW = cn(
  'flex h-auto min-h-16 items-center justify-start gap-3 rounded-none px-0 py-2.5 text-start font-normal disabled:opacity-100 md:w-[calc(100%+1.5rem)]',
  ROW_HOVER,
);

function PickLabel({ title, children }: { title: string; children: ReactNode }) {
  return (
    <>
      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="text-base font-semibold">{title}</span>
        {children}
      </span>
      <ChevronRight aria-hidden className="mx-0! size-4.5 shrink-0 text-muted" />
    </>
  );
}

function ChangesRow({ mediaItemId, onOpen }: { mediaItemId: string; onOpen: () => void }) {
  const { title, text } = useTranslation().dict.fixText.changes;

  return (
    <ForwardLink
      href={titleChangesRoute(mediaItemId)}
      onClick={onOpen}
      className={cn(
        PICK_ROW,
        'text-foreground no-underline outline-none focus-visible:outline-2 focus-visible:outline-focus',
      )}
    >
      <PickLabel title={title}>
        <span className="truncate text-sm text-muted">{text}</span>
      </PickLabel>
    </ForwardLink>
  );
}

interface PickRowProps {
  field: PickedField;
  context: FixFormState['context'];
  onPick: (field: PickedField) => void;
}

function PickRow({ field, context, onPick }: PickRowProps) {
  const { dict, locale } = useTranslation();
  const text = context.data && shownTextOf(field, context.data, locale);

  return (
    <Button
      variant="ghost"
      fullWidth
      isDisabled={!context.data}
      onPress={() => onPick(field)}
      className={PICK_ROW}
    >
      <PickLabel title={fieldLabel(field, dict)}>
        {context.data ? (
          <PickText>{text ?? dict.fixText.noText}</PickText>
        ) : (
          <span className="flex h-5 items-center">
            <Skeleton className="h-3.5 w-3/5 rounded-full" />
          </span>
        )}
      </PickLabel>
    </Button>
  );
}

function useUndoToast(place: FixPlace) {
  const { dict } = useTranslation();
  const undo = useUndoPublished(place);
  const { first } = dict.fixText;

  return (published: PublishedFix[], isFirstEver: boolean) => {
    if (published.length === 0) return;
    showUndoToast({
      key: `fix-text:${place.mediaItemId}`,
      ...(isFirstEver
        ? { message: first.title, description: first.text }
        : { message: dict.fixText.published }),
      undoLabel: dict.fixText.revert,
      timeout: UNDO_TIMEOUT_MS,
      onUndo: () => undo.mutate(published),
    });
  };
}

export interface FixTitleDialogProps {
  media: { mediaItemId: string; title: string };
  isOpen: boolean;
  onClose: () => void;
}

export function FixTitleDialog({ media, isOpen, onClose }: FixTitleDialogProps) {
  const { dict, locale } = useTranslation();
  const [place] = useState<FixPlace>({ mediaItemId: media.mediaItemId });
  const [fields, setFields] = useState<readonly TextFixField[]>([]);
  const [isPickCovered, setIsPickCovered] = useState(false);
  const offerUndo = useUndoToast(place);
  const form = useFixForm({
    place,
    fields,
    onPublished: (published, isFirstEver) => {
      onClose();
      offerUndo(published, isFirstEver);
    },
  });
  const { context } = form;
  const pick = (picked: PickedField) => {
    if (context.data) setFields(fieldsToFix(picked, context.data, locale));
  };

  return (
    <>
      <ResponsiveDialog
        isOpen={isOpen}
        onOpenChange={(open) => {
          if (!open) onClose();
        }}
        isCoveredByFullSheet={isPickCovered}
        title={dict.fixText.pickTitle}
      >
        {context.isError ? (
          <SectionError
            title={dict.fixText.loadFailed}
            onRetry={() => void context.refetch()}
            isRetrying={context.isFetching}
          />
        ) : (
          <ul className="divide-y divide-separator md:divide-y-0">
            {PICKED_FIELDS.map((candidate) => (
              <li key={candidate}>
                <PickRow field={candidate} context={context} onPick={pick} />
              </li>
            ))}
            <li>
              <ChangesRow mediaItemId={media.mediaItemId} onOpen={onClose} />
            </li>
          </ul>
        )}
      </ResponsiveDialog>
      <FixFormDialog
        form={form}
        fields={fields}
        isOpen={isOpen && fields.length > 0}
        title={media.title}
        onSheetSettledOpen={() => setIsPickCovered(true)}
        onClose={onClose}
      />
    </>
  );
}
