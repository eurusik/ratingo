'use client';

import { Button } from '@heroui/react';
import { Check } from 'lucide-react';
import { useTranslation } from '@/shared/i18n';
import { Reveal } from '@/shared/ui';
import type { FixPlace } from '../model/fix-target';
import type { PublishedFix } from '../model/use-fix-form';
import { useUndoPublished } from '../model/use-undo-published';

interface PublishedNoticeProps {
  place: FixPlace;
  published: readonly PublishedFix[];
  onSettled: () => void;
}

export function PublishedNotice({ place, published, onSettled }: PublishedNoticeProps) {
  const { dict } = useTranslation();
  const undo = useUndoPublished(place);
  const undoAll = () =>
    undo.mutate(published, {
      onSuccess: (outcome) => {
        if (outcome !== 'failed') onSettled();
      },
    });

  return (
    <Reveal>
      <div
        role="status"
        className="flex min-h-14 items-center gap-1 rounded-[20px] bg-surface-secondary ps-4 pe-1.5"
      >
        <Check aria-hidden className="me-1 size-5 shrink-0 text-success" strokeWidth={2.6} />
        <span className="min-w-0 flex-1 text-sm font-semibold">{dict.fixText.published}</span>
        <Button
          variant="ghost"
          size="sm"
          isPending={undo.isPending}
          onPress={undoAll}
          className="min-h-tap shrink-0 px-2.5 font-bold text-accent"
        >
          {dict.fixText.revert}
        </Button>
      </div>
    </Reveal>
  );
}
