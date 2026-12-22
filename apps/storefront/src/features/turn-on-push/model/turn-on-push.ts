'use client';

import { useCallback } from 'react';
import { toast } from '@heroui/react';
import { usePushDevice } from '@/entities/push-device';
import { useTranslation } from '@/shared/i18n';
import { track } from '@/shared/lib';

export type PushOrigin = 'settings' | 'center' | 'bell' | 'ask';

export function useTurnOnPush(origin: PushOrigin) {
  const { dict } = useTranslation();
  const { state, turnOn } = usePushDevice();

  const run = useCallback(async () => {
    const result = await turnOn();
    track('push_device', { action: result, origin });
    if (result === 'offline') toast.danger(dict.push.offline);
    return result;
  }, [turnOn, origin, dict]);

  return { turnOn: run, isTurningOn: state.status === 'turning-on' };
}
