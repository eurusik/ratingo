'use client';

import { useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import { toast } from '@heroui/react';
import { useRevertFix, type RevertOutcome } from '@/features/fix-text';
import type { RevisionDetails, RevisionReason } from '@/shared/api';
import { useTranslation } from '@/shared/i18n';

interface RevertRequest {
  details: RevisionDetails;
  reason?: RevisionReason;
}

export function useRevertRevision(onSettled: () => void) {
  const { dict } = useTranslation();
  const revertFix = useRevertFix();
  const [revertedHeadSeq, setRevertedHeadSeq] = useState<number>();
  const copy = dict.moderation.revert;

  const revert = async ({ details, reason }: RevertRequest): Promise<RevertOutcome> => {
    const { title, seasonNumber, episodeNumber, laterChanges } = details;
    const episode =
      seasonNumber === null || episodeNumber === null ? undefined : { seasonNumber, episodeNumber };
    const outcome = await revertFix({
      place: { mediaItemId: title.id, episode },
      field: details.field,
      revisionId: details.id,
      expectedHeadSeq: details.headSeq,
      reason,
      textBefore: details.textBefore,
      textsAfter: [details, ...laterChanges].map(({ textAfter }) => textAfter),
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
