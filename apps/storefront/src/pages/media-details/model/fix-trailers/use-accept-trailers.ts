'use client';

import { useQueryClient } from '@tanstack/react-query';
import { useAuth } from '@ratingo/web-core/auth';
import {
  TRAILER_FIELD,
  rememberPublishedValues,
  useRefreshSite,
  type FixPlace,
  type OfferUndo,
} from '@/entities/fix';
import { completeFirstFix } from '@/entities/team-role';
import { MODERATION_QUERY_KEY, type TitleTrailers, type TrailerFixResult } from '@/shared/api';
import type { ListSwitch } from '../switched-list/move-between-lists';
import { moveTrailer } from './move-trailer';
import { titleTrailersKey } from './use-title-trailers';

export interface TrailerSwitchRequest {
  key: string;
  headSeq: number;
  action: ListSwitch;
}

export function trailerSwitchKey(mediaItemId: string) {
  return [...MODERATION_QUERY_KEY, 'switch-trailer', mediaItemId] as const;
}

export function useAcceptTrailers({ mediaItemId }: FixPlace, offerUndo: OfferUndo) {
  const queryClient = useQueryClient();
  const { user } = useAuth();
  const refreshSite = useRefreshSite();

  const switchesInFlight = (settled?: TrailerSwitchRequest): TrailerSwitchRequest[] =>
    queryClient
      .getMutationCache()
      .findAll({ mutationKey: trailerSwitchKey(mediaItemId), status: 'pending' })
      .map(({ state }) => state.variables as TrailerSwitchRequest)
      .filter((request) => request !== settled);

  const showTrailers = (trailers: TitleTrailers, settled?: TrailerSwitchRequest) => {
    queryClient.setQueryData<TitleTrailers>(
      titleTrailersKey(mediaItemId),
      switchesInFlight(settled).reduce(
        (list, { key, action }) => moveTrailer(list, key, action),
        trailers,
      ),
    );
  };

  const refresh = (settled?: TrailerSwitchRequest) => {
    if (switchesInFlight(settled).length === 0) refreshSite();
  };

  const accept = (
    { change, trailers }: TrailerFixResult,
    message?: string,
    settled?: TrailerSwitchRequest,
  ) => {
    showTrailers(trailers, settled);
    rememberPublishedValues({ mediaItemId }, [{ field: TRAILER_FIELD, value: null, replaced: [] }]);
    refresh(settled);
    if (!change) return;
    const { revisionId, seq } = change;
    offerUndo([{ field: TRAILER_FIELD, revisionId, seq, valueBefore: null, valueAfter: null }], {
      isFirstEver: completeFirstFix(user?.id),
      message,
    });
  };

  return { accept, refresh };
}
