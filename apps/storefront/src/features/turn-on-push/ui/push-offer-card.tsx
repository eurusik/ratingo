'use client';

import { Button, Card, CloseButton } from '@heroui/react';
import { useTranslation } from '@/shared/i18n';
import { usePushOffer } from '../model/use-push-offer';
import { InstallSteps } from './install-steps';

export function PushOfferCard() {
  const { dict } = useTranslation();
  const copy = dict.push;
  const offer = usePushOffer('center');
  const acceptLabel = offer.needsInstall ? copy.showSteps : copy.offer.accept;

  return (
    <>
      {offer.isShown ? (
        <Card
          role="region"
          aria-label={copy.offer.title}
          className="relative gap-3.5 md:flex-row md:items-center md:gap-4 md:py-4 md:ps-6 md:pe-3"
        >
          <Card.Header className="gap-1 pe-10 md:flex-1 md:pe-0">
            <Card.Title className="text-[17px] leading-snug font-extrabold">
              {copy.offer.title}
            </Card.Title>
            <Card.Description className="text-pretty">
              <span className="md:hidden">{copy.offer.text}</span>
              <span className="max-md:hidden">{copy.offer.textDesktop}</span>
            </Card.Description>
          </Card.Header>
          <Button
            isPending={offer.isTurningOn}
            onPress={offer.accept}
            className="h-12 w-full rounded-full text-[15px] font-bold md:h-11 md:w-auto md:shrink-0"
          >
            {offer.isTurningOn ? copy.turningOn : acceptLabel}
          </Button>
          <CloseButton
            aria-label={copy.offer.hide}
            onPress={offer.refuse}
            className="absolute end-1.5 top-1.5 size-tap bg-transparent md:static md:shrink-0"
          />
        </Card>
      ) : null}
      <InstallSteps {...offer.steps} />
    </>
  );
}
