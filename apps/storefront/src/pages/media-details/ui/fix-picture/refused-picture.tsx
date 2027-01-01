'use client';

import type { ReactNode } from 'react';
import { CircleAlert } from 'lucide-react';
import type { ImageKind } from '@/shared/api';
import { interpolate, useTranslation } from '@/shared/i18n';
import { ReturningImage } from '@/shared/ui';
import {
  SMALLEST_PICTURE,
  type ShapeProblem,
} from '@/pages/media-details/model/fix-picture/picture-file';
import type {
  LocalPicture,
  RefusedOwnPicture,
} from '@/pages/media-details/model/fix-picture/use-own-picture';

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

interface RefusedPictureProps {
  kind: ImageKind;
  own: RefusedOwnPicture;
  upload: ReactNode;
}

export function RefusedPicture({ kind, own, upload }: RefusedPictureProps) {
  const copy = useTranslation().dict.fixPicture.own;

  if (own.status === 'wrongShape') {
    return <WrongShape kind={kind} problem={own.problem} picture={own.picture} />;
  }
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
