'use client';

import type { ReactNode } from 'react';
import { Button, Skeleton } from '@heroui/react';
import { Check } from 'lucide-react';
import { interpolate, useTranslation } from '@/shared/i18n';
import {
  isRefused,
  type OwnPicture,
  type RefusedOwnPicture,
} from '@/pages/media-details/model/fix-picture/use-own-picture';
import { PosterShowcase, type CurrentPicture } from './poster-preview';
import { RefusedPicture } from './refused-picture';

type ShownPicture = Exclude<OwnPicture, RefusedOwnPicture>;

function CheckLine({ children }: { children: string }) {
  return (
    <li className="flex items-start gap-2 text-[15px] leading-snug tabular-nums">
      <Check aria-hidden className="mt-px size-4.5 shrink-0 text-success" strokeWidth={2.6} />
      {children}
    </li>
  );
}

interface PictureAction {
  label: string;
  onPress: () => void;
}

interface AboutPosterProps {
  own: ShownPicture;
  action?: PictureAction;
}

function AboutPoster({ own, action }: AboutPosterProps) {
  const copy = useTranslation().dict.fixPicture.own;
  const isChecking = own.status === 'checking';

  return (
    <div className="flex flex-col items-start gap-2">
      <h3 className="text-lg leading-tight font-bold">
        <span role="status">{isChecking ? copy.checking : copy.title}</span>
      </h3>
      {isChecking ? (
        <div className="flex h-5.25 w-3/4 items-center">
          <Skeleton className="h-3.5 w-full rounded-full" />
        </div>
      ) : (
        <ul className="flex flex-col gap-1.5">
          <CheckLine>
            {own.status === 'ready' && own.isCropped
              ? copy.sizeFitsCropped
              : interpolate(copy.sizeFits, {
                  width: own.picture.width,
                  height: own.picture.height,
                })}
          </CheckLine>
        </ul>
      )}
      {action ? (
        <Button
          variant="ghost"
          onPress={action.onPress}
          className="-my-1.5 -ms-2 min-h-tap px-2 text-[15px] font-semibold text-accent"
        >
          {action.label}
        </Button>
      ) : null}
    </div>
  );
}

interface OwnPosterViewProps {
  own: OwnPicture;
  current: CurrentPicture | null;
  upload: ReactNode;
  languageField: ReactNode;
  action?: PictureAction;
}

export function OwnPosterView({ own, current, upload, languageField, action }: OwnPosterViewProps) {
  if (isRefused(own)) return <RefusedPicture kind="poster" own={own} upload={upload} />;

  return (
    <PosterShowcase
      image={own.status === 'checking' ? null : own.picture.image}
      current={current}
      isCompact
    >
      <AboutPoster own={own} action={action} />
      {languageField}
    </PosterShowcase>
  );
}
