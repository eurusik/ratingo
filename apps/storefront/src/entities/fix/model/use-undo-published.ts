'use client';

import { useRef } from 'react';
import { useMutation } from '@tanstack/react-query';
import { toast } from '@heroui/react';
import { useTranslation } from '@/shared/i18n';
import type { FixPlace, PublishedFix } from './fix-target';
import { useRevertFix, type RevertOutcome } from './use-revert-fix';

export function useUndoPublished(place: FixPlace) {
  const { dict } = useTranslation();
  const revertFix = useRevertFix();
  const undone = useRef(new Set<string>());

  const undoAll = async (published: readonly PublishedFix[]): Promise<RevertOutcome> => {
    for (const fix of published) {
      const { field, stillPath, revisionId, seq, valueBefore, valueAfter } = fix;
      if (undone.current.has(revisionId)) continue;
      const outcome = await revertFix({
        place: { ...place, stillPath },
        field,
        revisionId,
        expectedHeadSeq: seq,
        valueBefore,
        valuesAfter: [valueAfter],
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
