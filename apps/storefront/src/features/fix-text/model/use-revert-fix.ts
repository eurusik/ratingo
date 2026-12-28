'use client';

import { useCallback } from 'react';
import { ErrorCode, getApiErrorCode } from '@ratingo/web-core/api';
import { moderationApi, type FixField, type RevisionReason } from '@/shared/api';
import type { FixPlace } from './fix-target';
import { rememberPublishedTexts } from './published-texts';
import { useRefreshTexts } from './refresh-texts';

export interface RevertedFix {
  place: FixPlace;
  field: FixField;
  revisionId: string;
  expectedHeadSeq: number;
  reason?: RevisionReason;
  textBefore: string | null;
  textsAfter: readonly (string | null)[];
}

export type RevertOutcome = 'reverted' | 'outdated' | 'failed';

const OUTDATED_CODES = [
  ErrorCode.HISTORY_CHANGED,
  ErrorCode.TARGET_CHANGED,
  ErrorCode.CANNOT_REVERT,
] as const;

async function sendRevert({
  revisionId,
  expectedHeadSeq,
  reason,
}: RevertedFix): Promise<RevertOutcome> {
  try {
    await moderationApi.revert(revisionId, { expectedHeadSeq, ...(reason && { reason }) });
    return 'reverted';
  } catch (error) {
    const code = await getApiErrorCode(error);
    if (code === ErrorCode.ALREADY_REVERTED) return 'reverted';
    if (OUTDATED_CODES.some((outdated) => outdated === code)) return 'outdated';
    console.error('Reverting a change failed', { revisionId, error });
    return 'failed';
  }
}

export function useRevertFix(): (fix: RevertedFix) => Promise<RevertOutcome> {
  const refreshTexts = useRefreshTexts();

  return useCallback(
    async (fix: RevertedFix) => {
      const outcome = await sendRevert(fix);
      if (outcome === 'reverted') {
        rememberPublishedTexts(fix.place, [
          { field: fix.field, text: fix.textBefore, replaced: fix.textsAfter },
        ]);
      }
      if (outcome !== 'failed') refreshTexts();
      return outcome;
    },
    [refreshTexts],
  );
}
