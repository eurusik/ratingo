'use client';

import type { ReactNode } from 'react';
import { Skeleton } from '@heroui/react';
import { interpolate, useTranslation } from '@/shared/i18n';
import { ReturningImage } from '@/shared/ui';
import {
  isRefused,
  type OwnPicture,
} from '@/pages/media-details/model/fix-picture/use-own-picture';
import { RefusedPicture } from '../fix-picture/refused-picture';
import { SendingProgress } from '../fix-picture/sending-progress';

interface OwnBackdropViewProps {
  own: OwnPicture;
  sentPercent: number | undefined;
  upload: ReactNode;
}

export function OwnBackdropView({ own, sentPercent, upload }: OwnBackdropViewProps) {
  const copy = useTranslation().dict.fixPicture.own;
  if (isRefused(own)) return <RefusedPicture kind="backdrop" own={own} upload={upload} />;

  const isSending = sentPercent !== undefined;
  const sendingStatus = isSending ? interpolate(copy.sending, { percent: sentPercent }) : null;
  const status = own.status === 'checking' ? copy.checking : sendingStatus;

  return (
    <div className="flex flex-col gap-4.5">
      {own.status === 'checking' ? (
        <Skeleton className="aspect-video w-full rounded-[20px]" />
      ) : (
        <span className="poster-outline relative block aspect-video overflow-hidden rounded-[20px] bg-default motion-safe:animate-fade-in">
          <ReturningImage
            fill
            unoptimized
            src={own.picture.image.medium}
            alt=""
            className="object-cover"
          />
        </span>
      )}
      {status ? <p className="text-lg leading-tight font-bold tabular-nums">{status}</p> : null}
      {isSending ? <SendingProgress percent={sentPercent} /> : null}
    </div>
  );
}
