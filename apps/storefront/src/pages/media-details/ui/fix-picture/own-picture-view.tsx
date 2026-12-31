'use client';

import type { ReactNode } from 'react';
import { Button, ProgressBar, Skeleton } from '@heroui/react';
import { Check, CircleAlert } from 'lucide-react';
import type { ImageKind, ImageUrls } from '@/shared/api';
import { interpolate, useTranslation } from '@/shared/i18n';
import { ReturningImage } from '@/shared/ui';
import {
  SMALLEST_PICTURE,
  type ShapeProblem,
} from '@/pages/media-details/model/fix-picture/picture-file';
import type {
  LocalPicture,
  OwnPicture,
} from '@/pages/media-details/model/fix-picture/use-own-picture';
import { PosterShowcase, type CurrentPicture } from './poster-preview';

type ShownPicture = Extract<OwnPicture, { status: 'checking' | 'ready' | 'saved' }>;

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

interface AboutPictureProps {
  kind: ImageKind;
  own: ShownPicture;
  action?: PictureAction;
}

function AboutPicture({ kind, own, action }: AboutPictureProps) {
  const copy = useTranslation().dict.fixPicture.own;
  const isChecking = own.status === 'checking';

  return (
    <div className="flex flex-col items-start gap-2">
      <h3 className="text-lg leading-tight font-bold">
        <span role="status">{isChecking ? copy.checking : copy.title[kind]}</span>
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

interface WrongShapeProps {
  kind: ImageKind;
  problem: ShapeProblem;
  picture: LocalPicture;
}

function WrongShape({ kind, problem, picture }: WrongShapeProps) {
  const copy = useTranslation().dict.fixPicture.own;
  const { image, width, height } = picture;
  const smallest = SMALLEST_PICTURE[kind];
  const title = problem === 'too_small' ? copy.too_small.title : copy.wrong_shape.title[kind];
  const text =
    problem === 'too_small'
      ? interpolate(copy.too_small.text, {
          minWidth: smallest.width,
          minHeight: smallest.height,
          width,
          height,
        })
      : interpolate(copy.wrong_shape.text[kind], { width, height });

  return (
    <div className="flex flex-col gap-5 motion-safe:animate-fade-in md:grid md:grid-cols-[240px_minmax(0,1fr)] md:gap-7">
      <ReturningImage
        unoptimized
        src={image.medium}
        width={width}
        height={height}
        alt=""
        className="mx-auto h-auto max-h-[45vh] w-auto max-w-[min(56vw,240px)] rounded-[20px] object-contain md:mx-0"
      />
      <div role="alert" className="flex items-start gap-3">
        <CircleAlert aria-hidden className="mt-px size-5 shrink-0 text-danger" />
        <div className="flex min-w-0 flex-col gap-1">
          <h3 className="text-base leading-snug font-bold text-danger">{title}</h3>
          <p className="text-[15px] leading-snug text-muted">{text}</p>
        </div>
      </div>
    </div>
  );
}

interface OwnPictureViewProps {
  kind: ImageKind;
  own: OwnPicture;
  current: CurrentPicture | null;
  upload: ReactNode;
  languageField: ReactNode;
  renderPagePreview: (image: ImageUrls) => ReactNode;
  action?: PictureAction;
}

export function OwnPictureView({
  kind,
  own,
  current,
  upload,
  languageField,
  renderPagePreview,
  action,
}: OwnPictureViewProps) {
  const { own: copy, preview } = useTranslation().dict.fixPicture;

  if (own.status === 'wrongFile') {
    return (
      <div className="flex flex-col gap-4.5 motion-safe:animate-fade-in">
        <div role="alert" className="flex flex-col gap-1">
          <h3 className="text-lg font-bold">{copy.wrongFile}</h3>
          <p className="text-[15px] leading-snug text-muted">{copy.refused[own.problem]}</p>
        </div>
        {upload}
      </div>
    );
  }
  if (own.status === 'wrongShape') {
    return <WrongShape kind={kind} problem={own.problem} picture={own.picture} />;
  }
  const about = <AboutPicture kind={kind} own={own} action={action} />;
  const image = own.status === 'checking' ? null : own.picture.image;

  if (kind === 'poster') {
    return (
      <PosterShowcase image={image} current={current} isCompact>
        {about}
        {languageField}
      </PosterShowcase>
    );
  }
  return (
    <>
      {about}
      <p className="text-[15px] leading-snug text-muted">{preview.pageRule}</p>
      {image ? (
        renderPagePreview(image)
      ) : (
        <Skeleton className="aspect-video w-full rounded-[20px]" />
      )}
    </>
  );
}

export function SendingProgress({ percent }: { percent: number }) {
  const { sending } = useTranslation().dict.fixPicture.own;

  return (
    <ProgressBar
      aria-label={interpolate(sending, { percent })}
      value={percent}
      size="sm"
      className="gap-0"
    >
      <ProgressBar.Track>
        <ProgressBar.Fill />
      </ProgressBar.Track>
    </ProgressBar>
  );
}
