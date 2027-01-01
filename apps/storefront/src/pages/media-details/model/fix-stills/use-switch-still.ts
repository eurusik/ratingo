'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from '@heroui/react';
import { ErrorCode, getApiErrorCode } from '@ratingo/web-core/api';
import { useAuth } from '@ratingo/web-core/auth';
import {
  HIDDEN_STILL,
  STILL_FIELD,
  rememberPublishedValues,
  useClientKey,
  useRefreshSite,
  type OfferUndo,
} from '@/entities/fix';
import { completeFirstFix } from '@/entities/team-role';
import {
  MODERATION_QUERY_KEY,
  type ModeratedStill,
  type ModeratedStills,
  type StillFixResult,
} from '@/shared/api';
import { useModeratorRequest } from '@/shared/auth';
import { useTranslation } from '@/shared/i18n';
import {
  moveBetweenLists,
  putBackInLists,
  type ListSwitch,
} from '../switched-list/move-between-lists';
import { publishStill } from './publish-still';
import { moderatedStillsKey } from './use-moderated-stills';

export interface StillSwitchRequest extends Pick<ModeratedStill, 'path' | 'headSeq'> {
  action: ListSwitch;
}

const isStill =
  (path: string) =>
  (still: ModeratedStill): boolean =>
    still.path === path;

const storedValue = (isHidden: boolean) => (isHidden ? HIDDEN_STILL : null);

export function useSwitchStill(mediaItemId: string, offerUndo: OfferUndo) {
  const { dict } = useTranslation();
  const copy = dict.fixStills;
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const asModerator = useModeratorRequest();
  const clientKeyFor = useClientKey();
  const refreshSite = useRefreshSite();
  const queryKey = moderatedStillsKey(mediaItemId);
  const mutationKey = [...MODERATION_QUERY_KEY, 'switch-still', mediaItemId];

  const changeLists = (change: (stills: ModeratedStills) => ModeratedStills) =>
    queryClient.setQueryData<ModeratedStills>(queryKey, (stills) => stills && change(stills));
  const refresh = () => {
    if (queryClient.isMutating({ mutationKey }) <= 1) refreshSite();
  };
  const giveUp = ({ path }: StillSwitchRequest, before: ModeratedStills | undefined) => {
    if (before) changeLists((stills) => putBackInLists(stills, before, isStill(path)));
    refresh();
  };
  const accept = ({ path, action }: StillSwitchRequest, { change }: StillFixResult) => {
    const isHidden = action === 'hide';
    const valueBefore = storedValue(!isHidden);
    const valueAfter = storedValue(isHidden);
    rememberPublishedValues({ mediaItemId, stillPath: path }, [
      { field: STILL_FIELD, value: valueAfter, replaced: [valueBefore] },
    ]);
    refresh();
    if (!change) return;
    const { revisionId, seq } = change;
    offerUndo([{ field: STILL_FIELD, stillPath: path, revisionId, seq, valueBefore, valueAfter }], {
      isFirstEver: completeFirstFix(user?.id),
      message: copy.switched[action],
    });
  };

  const { mutate } = useMutation({
    mutationKey,
    networkMode: 'always',
    mutationFn: ({ path, headSeq, action }: StillSwitchRequest) => {
      const isHidden = action === 'hide';
      const request = { mediaItemId, path, isHidden, expectedHeadSeq: headSeq };
      return asModerator(() => publishStill({ clientKey: clientKeyFor(request), ...request }));
    },
    onMutate: async ({ path, action }) => {
      await queryClient.cancelQueries({ queryKey });
      const before = queryClient.getQueryData<ModeratedStills>(queryKey);
      changeLists((stills) => moveBetweenLists(stills, isStill(path), action));
      return before;
    },
    onSuccess: (outcome, request, before) => {
      if (outcome.kind === 'saved') {
        accept(request, outcome);
      } else {
        giveUp(request, before);
        toast.danger(copy[outcome.kind]);
      }
    },
    onError: async (error, request, before) => {
      giveUp(request, before);
      const hasLostAccess = (await getApiErrorCode(error)) === ErrorCode.MODERATION_ACCESS_REQUIRED;
      toast.danger(hasLostAccess ? copy.lostAccess : copy.failed);
    },
  });

  return mutate;
}
