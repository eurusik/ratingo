'use client';

import { useRef } from 'react';
import { useMutation } from '@tanstack/react-query';
import { toast } from '@heroui/react';
import { useTranslation } from '@/shared/i18n';
import type { FixPlace } from './fix-target';
import type { PublishedFix } from './use-fix-form';
import { useRevertFix, type RevertOutcome } from './use-revert-fix';

export function useUndoPublished(place: FixPlace) {
  const { dict } = useTranslation();
  const revertFix = useRevertFix();
  const undone = useRef(new Set<string>());

  const undoAll = async (published: readonly PublishedFix[]): Promise<RevertOutcome> => {
    for (const { field, revisionId, seq, textBefore, textAfter } of published) {
      if (undone.current.has(revisionId)) continue;
      const outcome = await revertFix({
        place,
        field,
        revisionId,
        expectedHeadSeq: seq,
        textBefore,
        textsAfter: [textAfter],
      });
      if (outcome !== 'reverted') return outcome;
      undone.current.add(revisionId);
    }
    return 'reverted';
  };

  return useMutation({
    mutationFn: undoAll,
    networkMode: 'always',
    onSuccess: (outcome) => {
      const message = dict.fixText.undo[outcome];
      if (outcome === 'reverted') toast.success(message);
      else toast.danger(message);
    },
  });
}
