'use client';

import { useCallback, useEffect, useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useAuth } from '@ratingo/web-core/auth';
import { useTranslation } from '@/shared/i18n';
import { pushConfigQuery } from './push-config';
import {
  checkPushDevice,
  forgetPushDevice,
  turnPushOff,
  turnPushOn,
  type PushAccount,
  type TurnOnResult,
} from './push-device';
import { pushOwner } from './push-owner';
import { pushState, usePushState, type PushState } from './push-state';

const RECHECK_EVERY_MS = 60 * 1000;

function usePushAccount(): { account: PushAccount | null; hasFailed: boolean } {
  const { user } = useAuth();
  const { locale } = useTranslation();
  const userId = user?.id;
  const { data: config, isError } = useQuery({ ...pushConfigQuery, enabled: Boolean(userId) });
  const publicKey = config?.publicKey;
  const account = useMemo(
    () => (userId && publicKey !== undefined ? { userId, publicKey, locale } : null),
    [userId, publicKey, locale],
  );
  return { account, hasFailed: isError && publicKey === undefined };
}

export function useSyncPushDevice(): void {
  const { user, isLoading } = useAuth();
  const { account, hasFailed } = usePushAccount();
  const isSignedOut = !isLoading && !user;

  useEffect(() => {
    if (isSignedOut) void forgetPushDevice();
  }, [isSignedOut]);

  useEffect(() => {
    if (hasFailed) pushState.write({ status: 'unavailable' });
  }, [hasFailed]);

  useEffect(() => {
    if (!account) return;
    let checkedAt = Date.now();
    void checkPushDevice(account);

    const recheck = () => {
      checkedAt = Date.now();
      void checkPushDevice(account);
    };
    const onReturn = () => {
      const isBlocked = pushState.read().status === 'blocked';
      const isDue = Date.now() - checkedAt >= RECHECK_EVERY_MS;
      if (document.visibilityState === 'visible' && (isBlocked || isDue)) recheck();
    };
    document.addEventListener('visibilitychange', onReturn);
    const stopWatchingTabs = pushOwner.onChangeInOtherTab(recheck);
    return () => {
      document.removeEventListener('visibilitychange', onReturn);
      stopWatchingTabs();
    };
  }, [account]);
}

export interface PushDeviceControl {
  state: PushState;
  turnOn: () => Promise<TurnOnResult>;
  turnOff: () => Promise<void>;
}

export function usePushDevice(): PushDeviceControl {
  const state = usePushState();
  const { account } = usePushAccount();
  const turnOn = useCallback(async () => (account ? turnPushOn(account) : 'failed'), [account]);
  return { state, turnOn, turnOff: turnPushOff };
}
