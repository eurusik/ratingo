'use client';

import { useState } from 'react';
import { toast } from '@heroui/react';
import { refusePush, useCanOfferPush, usePushState } from '@/entities/push-device';
import { useTranslation } from '@/shared/i18n';
import { useTurnOnPush, type PushOrigin } from './turn-on-push';

export function usePushOffer(origin: PushOrigin) {
  const { dict } = useTranslation();
  const canOffer = useCanOfferPush();
  const needsInstall = usePushState().status === 'needs-install';
  const { turnOn, isTurningOn } = useTurnOnPush(origin);
  const [hasStarted, setHasStarted] = useState(false);
  const [areStepsOpen, setAreStepsOpen] = useState(false);

  const accept = async () => {
    if (needsInstall) {
      setAreStepsOpen(true);
      return;
    }
    setHasStarted(true);
    const result = await turnOn();
    setHasStarted(false);
    if (result === 'on') toast.success(dict.push.on);
    if (result === 'blocked') toast(dict.push.waitsInBell);
    if (result === 'failed') toast.danger(dict.push.failed);
  };

  return {
    isShown: canOffer || (hasStarted && isTurningOn),
    isTurningOn,
    needsInstall,
    accept: () => void accept(),
    refuse: refusePush,
    steps: { isOpen: areStepsOpen, onOpenChange: setAreStepsOpen },
  };
}
