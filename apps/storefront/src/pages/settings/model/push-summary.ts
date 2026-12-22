'use client';

import { usePushState, type PushState } from '@/entities/push-device';
import { useTranslation } from '@/shared/i18n';
import { useFollowedSummary } from './followed-queries';

type KnownState = 'on' | 'off' | 'blocked';

function knownState({ status }: PushState): KnownState | null {
  if (status === 'on' || status === 'blocked') return status;
  return status === 'off' || status === 'turning-on' ? 'off' : null;
}

export function usePushHeaderSummary(): string | undefined {
  const { dict } = useTranslation();
  const followedSummary = useFollowedSummary();
  const state = knownState(usePushState());
  return state ? dict.settings.notifications.state[state] : followedSummary;
}

export function usePushRowSummary(): string | undefined {
  const { dict } = useTranslation();
  const followedSummary = useFollowedSummary();
  const copy = dict.settings.notifications.stateShort;
  const state = usePushState();
  if (state.status === 'unknown') return undefined;
  if (state.status === 'unavailable') return followedSummary;
  return state.status === 'on' ? copy.on : copy.off;
}
