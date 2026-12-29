'use client';

import { useState } from 'react';
import { Button, Skeleton } from '@heroui/react';
import { ChevronRight } from 'lucide-react';
import { cn } from '@ratingo/web-core/lib';
import type { FixField } from '@/shared/api';
import { useTranslation } from '@/shared/i18n';
import { showUndoToast, useContentReveal } from '@/shared/lib';
import { ResponsiveDialog, ROW_HOVER, SectionError } from '@/shared/ui';
import type { FixPlace } from '../model/fix-target';
import { useFixForm, type FixFormState, type PublishedFix } from '../model/use-fix-form';
import { useUndoPublished } from '../model/use-undo-published';
import { fieldLabel } from './fix-fields';
import { FixFormDialog } from './fix-form-dialog';

const UNDO_TIMEOUT_MS = 8000;
const TITLE_FIELDS = ['media.title', 'media.overview'] as const satisfies FixField[];

function PickText({ children }: { children: string }) {
  const ref = useContentReveal<HTMLSpanElement>();
  return (
    <span ref={ref} className="truncate text-sm text-muted">
      {children}
    </span>
  );
}

interface PickRowProps {
  field: FixField;
  context: FixFormState['context'];
  onPick: (field: FixField) => void;
}

function PickRow({ field, context, onPick }: PickRowProps) {
  const { dict } = useTranslation();
  const text = context.data?.texts.find((candidate) => candidate.field === field)?.text;

  return (
    <Button
      variant="ghost"
      fullWidth
      isDisabled={!context.data}
      onPress={() => onPick(field)}
      className={cn(
        'h-auto min-h-16 justify-start gap-3 rounded-none px-0 py-2.5 text-start font-normal disabled:opacity-100 md:w-[calc(100%+1.5rem)]',
        ROW_HOVER,
      )}
    >
      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="text-base font-semibold">{fieldLabel(field, dict)}</span>
        {context.data ? (
          <PickText>{text ?? dict.fixText.noText}</PickText>
        ) : (
          <span className="flex h-5 items-center">
            <Skeleton className="h-3.5 w-3/5 rounded-full" />
          </span>
        )}
      </span>
      <ChevronRight aria-hidden className="size-4.5 shrink-0 text-muted" />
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
  const { dict } = useTranslation();
  const [place] = useState<FixPlace>({ mediaItemId: media.mediaItemId });
  const [field, setField] = useState<FixField>();
  const [isPickCovered, setIsPickCovered] = useState(false);
  const offerUndo = useUndoToast(place);
  const fields = field ? [field] : [];
  const form = useFixForm({
    place,
    fields,
    onPublished: (published, isFirstEver) => {
      onClose();
      offerUndo(published, isFirstEver);
    },
  });
  const { context } = form;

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
            {TITLE_FIELDS.map((candidate) => (
              <li key={candidate}>
                <PickRow field={candidate} context={context} onPick={setField} />
              </li>
            ))}
          </ul>
        )}
      </ResponsiveDialog>
      <FixFormDialog
        form={form}
        fields={fields}
        isOpen={isOpen && field !== undefined}
        title={media.title}
        onSheetSettledOpen={() => setIsPickCovered(true)}
        onClose={onClose}
      />
    </>
  );
}
