'use client';

import { usePathname } from 'next/navigation';
import { Button } from '@heroui/react';
import { useTranslation } from '@/shared/i18n';
import { closeUndoToast, showUndoToast } from '@/shared/lib';
import type { FixPlace, PublishedFix } from './fix-target';
import { useUndoPublished } from './use-undo-published';

const UNDO_TIMEOUT_MS = 8000;

interface UndoOffer {
  isFirstEver: boolean;
  message?: string;
  onFixMore?: () => void;
}

export type OfferUndo = (published: readonly PublishedFix[], offer: UndoOffer) => void;

interface FixMoreButtonProps {
  label: string;
  page: string | null;
  onPress: () => void;
}

function FixMoreButton({ label, page, onPress }: FixMoreButtonProps) {
  const isStillThere = usePathname() === page;
  if (!isStillThere) return null;

  return (
    <Button
      variant="ghost"
      size="sm"
      onPress={onPress}
      className="-my-2 -ms-2.5 min-h-tap px-2.5 font-semibold text-accent"
    >
      {label}
    </Button>
  );
}

export function useUndoToast(place: FixPlace): OfferUndo {
  const { dict } = useTranslation();
  const page = usePathname();
  const undo = useUndoPublished(place);
  const { first, published: onSite, revert: undoLabel, fixMore } = dict.fixText;
  const key = `fix:${place.mediaItemId}`;

  return (published, { isFirstEver, message = onSite, onFixMore }) => {
    if (published.length === 0) return;
    showUndoToast({
      key,
      message: isFirstEver ? first.title : message,
      description:
        isFirstEver || onFixMore ? (
          <span className="flex flex-col items-start">
            {isFirstEver ? first.text : null}
            {onFixMore ? (
              <FixMoreButton
                label={fixMore}
                page={page}
                onPress={() => {
                  closeUndoToast(key);
                  onFixMore();
                }}
              />
            ) : null}
          </span>
        ) : undefined,
      undoLabel,
      timeout: UNDO_TIMEOUT_MS,
      onUndo: () => undo.mutate(published),
    });
  };
}
