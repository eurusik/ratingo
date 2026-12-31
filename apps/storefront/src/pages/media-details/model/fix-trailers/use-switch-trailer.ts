'use client';

import { useMutation, useMutationState, useQueryClient } from '@tanstack/react-query';
import { toast } from '@heroui/react';
import { ErrorCode, getApiErrorCode } from '@ratingo/web-core/api';
import { useClientKey, type FixPlace } from '@/entities/fix';
import type { TitleTrailers } from '@/shared/api';
import { useModeratorRequest } from '@/shared/auth';
import { useTranslation } from '@/shared/i18n';
import { moveTrailer, putTrailerBack } from './move-trailer';
import { publishTrailer, type TrailerOutcome } from './publish-trailer';
import {
  trailerSwitchKey,
  useAcceptTrailers,
  type OfferUndo,
  type TrailerSwitchRequest,
} from './use-accept-trailers';
import { titleTrailersKey } from './use-title-trailers';

export function useSwitchTrailer(place: FixPlace, offerUndo: OfferUndo) {
  const { mediaItemId } = place;
  const copy = useTranslation().dict.fixTrailer;
  const queryClient = useQueryClient();
  const asModerator = useModeratorRequest();
  const clientKeyFor = useClientKey();
  const { accept, refresh } = useAcceptTrailers(place, offerUndo);
  const mutationKey = trailerSwitchKey(mediaItemId);
  const queryKey = titleTrailersKey(mediaItemId);

  const changeList = (change: (trailers: TitleTrailers) => TitleTrailers) =>
    queryClient.setQueryData<TitleTrailers>(queryKey, (trailers) => trailers && change(trailers));
  const giveUp = (request: TrailerSwitchRequest, before: TitleTrailers | undefined) => {
    if (before) changeList((trailers) => putTrailerBack(trailers, before, request.key));
    refresh(request);
  };
  const refusalOf = (outcome: Exclude<TrailerOutcome, { kind: 'saved' }>): string => {
    if (outcome.kind === 'changedByOther') return copy.changedByOther;
    if (outcome.problem === 'trailer_unknown') return copy.gone;
    return outcome.problem === 'trailer_limit' ? copy.full : copy.failed;
  };

  const { mutate } = useMutation({
    mutationKey,
    networkMode: 'always',
    mutationFn: ({ key, headSeq, action }: TrailerSwitchRequest) => {
      const request = { mediaItemId, key, expectedHeadSeq: headSeq, action };
      return asModerator(() => publishTrailer({ clientKey: clientKeyFor(request), ...request }));
    },
    onMutate: async ({ key, action }) => {
      await queryClient.cancelQueries({ queryKey });
      const before = queryClient.getQueryData<TitleTrailers>(queryKey);
      changeList((trailers) => moveTrailer(trailers, key, action));
      return before;
    },
    onSuccess: (outcome, request, before) => {
      if (outcome.kind === 'saved') {
        accept(outcome, copy.switched[request.action], request);
      } else {
        giveUp(request, before);
        toast.danger(refusalOf(outcome));
      }
    },
    onError: async (error, request, before) => {
      giveUp(request, before);
      if ((await getApiErrorCode(error)) !== ErrorCode.MODERATION_ACCESS_REQUIRED) {
        toast.danger(copy.failed);
      }
    },
  });
  const switching = useMutationState({
    filters: { mutationKey, status: 'pending' },
    select: ({ state }) => (state.variables as TrailerSwitchRequest | undefined)?.key,
  });

  return {
    isSwitching: (key: string) => switching.includes(key),
    switchTrailer: (request: TrailerSwitchRequest) => {
      if (!switching.includes(request.key)) mutate(request);
    },
  };
}
