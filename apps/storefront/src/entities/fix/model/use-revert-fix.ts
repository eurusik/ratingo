'use client';

import { useCallback } from 'react';
import { ErrorCode, readApiError } from '@ratingo/web-core/api';
import { moderationApi, type FixField, type RevisionReason } from '@/shared/api';
import { useModeratorRequest, type ModeratorRequest } from '@/shared/auth';
import type { FixPlace } from './fix-target';
import { rememberPublishedValues } from './published-values';
import { useRefreshSite } from './refresh-site';

export interface RevertedFix {
  place: FixPlace;
  field: FixField;
  revisionId: string;
  expectedHeadSeq: number;
  reason?: RevisionReason;
  valueBefore: string | null;
  valuesAfter: readonly (string | null)[];
}

export type RevertOutcome = 'reverted' | 'outdated' | 'trailerLimit' | 'noAccess' | 'failed';

const OUTDATED_CODES = [
  ErrorCode.HISTORY_CHANGED,
  ErrorCode.TARGET_CHANGED,
  ErrorCode.CANNOT_REVERT,
] as const;

function isOverTrailerLimit(details: unknown): boolean {
  return (details as { problem?: string } | undefined)?.problem === 'trailer_limit';
}

async function sendRevert(
  { revisionId, expectedHeadSeq, reason }: RevertedFix,
  asModerator: ModeratorRequest,
): Promise<RevertOutcome> {
  try {
    await asModerator(() =>
      moderationApi.revert(revisionId, { expectedHeadSeq, ...(reason && { reason }) }),
    );
    return 'reverted';
  } catch (error) {
    const { code, details } = (await readApiError(error)) ?? {};
    if (code === ErrorCode.ALREADY_REVERTED) return 'reverted';
    if (code === ErrorCode.CANNOT_REVERT && isOverTrailerLimit(details)) return 'trailerLimit';
    if (OUTDATED_CODES.some((outdated) => outdated === code)) return 'outdated';
    if (code === ErrorCode.MODERATION_ACCESS_REQUIRED) return 'noAccess';
    console.error('Reverting a change failed', { revisionId, error });
    return 'failed';
  }
}

export function useRevertFix(): (fix: RevertedFix) => Promise<RevertOutcome> {
  const refreshSite = useRefreshSite();
  const asModerator = useModeratorRequest();

  return useCallback(
    async (fix: RevertedFix) => {
      const outcome = await sendRevert(fix, asModerator);
      if (outcome === 'reverted') {
        rememberPublishedValues(fix.place, [
          { field: fix.field, value: fix.valueBefore, replaced: fix.valuesAfter },
        ]);
      }
      if (outcome === 'reverted' || outcome === 'outdated') refreshSite();
      return outcome;
    },
    [asModerator, refreshSite],
  );
}
