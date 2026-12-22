'use client';

import { Button, CloseButton } from '@heroui/react';
import { useTranslation } from '@/shared/i18n';
import { usePushOffer } from '../model/use-push-offer';
import { InstallSteps } from './install-steps';

export function PushOfferLine() {
  const { dict } = useTranslation();
  const copy = dict.push;
  const offer = usePushOffer('bell');
  const acceptLabel = offer.needsInstall ? copy.showSteps : copy.turnOn;

  return (
    <>
      {offer.isShown ? (
        <div
          role="region"
          aria-label={copy.thisDevice}
          className="flex items-center gap-1.5 rounded-3xl bg-default py-2 ps-3.5 pe-1"
        >
          <p className="flex-1 text-sm leading-snug font-semibold">{copy.thisDevice}</p>
          <Button
            isPending={offer.isTurningOn}
            onPress={offer.accept}
            className="h-11 shrink-0 rounded-full px-3.5 text-[15px] font-bold"
          >
            {offer.isTurningOn ? copy.turningOn : acceptLabel}
          </Button>
          <CloseButton
            aria-label={copy.offer.hide}
            onPress={offer.refuse}
            className="h-11 w-10 shrink-0 bg-transparent"
          />
        </div>
      ) : null}
      <InstallSteps {...offer.steps} />
    </>
  );
}
