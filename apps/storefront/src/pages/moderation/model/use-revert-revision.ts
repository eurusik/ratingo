'use client';

import { useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import { toast } from '@heroui/react';
import { HIDDEN_STILL, isPictureField, useRevertFix, type RevertOutcome } from '@/entities/fix';
import type { Revision, RevisionDetails, RevisionPicture, RevisionReason } from '@/shared/api';
import { tmdbPathOf } from '@/shared/config';
import { useTranslation } from '@/shared/i18n';

interface RevertRequest {
  details: RevisionDetails;
  reason?: RevisionReason;
}

function pathOf(picture: RevisionPicture | null): string | null {
  return tmdbPathOf(picture?.image.original) ?? null;
}

function valueReturnedBy(details: RevisionDetails): string | null {
  const { field, textBefore, restoredPicture, still } = details;
  if (still) return still.kind === 'returned' ? HIDDEN_STILL : null;
  return isPictureField(field) ? pathOf(restoredPicture) : textBefore;
}

function valueSetBy({ field, textAfter, pictureAfter, still }: Revision): string | null {
  if (still) return still.kind === 'hidden' ? HIDDEN_STILL : null;
  return isPictureField(field) ? pathOf(pictureAfter) : textAfter;
}

export function useRevertRevision(onSettled: () => void) {
  const { dict } = useTranslation();
  const revertFix = useRevertFix();
  const [revertedHeadSeq, setRevertedHeadSeq] = useState<number>();
  const copy = dict.moderation.revert;

  const revert = async ({ details, reason }: RevertRequest): Promise<RevertOutcome> => {
    const { title, seasonNumber, episodeNumber, still, laterChanges } = details;
    const episode =
      seasonNumber === null || episodeNumber === null ? undefined : { seasonNumber, episodeNumber };
    const outcome = await revertFix({
      place: { mediaItemId: title.id, episode, stillPath: tmdbPathOf(still?.image.original) },
      field: details.field,
      revisionId: details.id,
      expectedHeadSeq: details.headSeq,
      reason,
      valueBefore: valueReturnedBy(details),
      valuesAfter: [details, ...laterChanges].map(valueSetBy),
    });
    if (outcome === 'reverted') setRevertedHeadSeq(details.headSeq);
    return outcome;
  };

  const mutation = useMutation({
    mutationFn: revert,
    networkMode: 'always',
    onSuccess: (outcome) => {
      if (outcome === 'reverted') toast.success(copy.done);
      else toast.danger(copy[outcome]);
      if (outcome !== 'failed') onSettled();
    },
  });

  return {
    isPending: mutation.isPending,
    canRevert: ({ canRevert, headSeq }: RevisionDetails) =>
      canRevert && headSeq !== revertedHeadSeq,
    send: (request: RevertRequest) => {
      if (!mutation.isPending) mutation.mutate(request);
    },
  };
}
