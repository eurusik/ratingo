'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import Image from 'next/image';
import { cn } from '@ratingo/web-core/lib';
import { isOnLightConnection, prefersReducedMotion, useTrueAfterHydration } from '@/shared/lib';
import { animateMascot } from './animate-mascot';
import type { MascotOpening } from './engine/pose';
import { fadeInFrameByFrame } from './fade-in';
import { MASCOT_ART, type MascotPose } from './mascot-art';
import { whenInSight } from './when-in-sight';

interface MascotProps {
  pose: MascotPose;
  opening?: MascotOpening;
  isBelowFold?: boolean;
  className?: string;
}

const HIDDEN_UNTIL_ENTRANCE = 'animate-mascot-reveal motion-reduce:animate-none';

type Arrival = 'awaited' | 'arriving' | 'settled';

const familiarPoses = new Set<MascotPose>();

const isStillHidden = (picture: HTMLElement) => getComputedStyle(picture).opacity === '0';

function showAtOnce(picture: HTMLElement) {
  picture.style.animation = 'none';
}

function reportStillPicture(error: unknown) {
  console.warn('Could not animate the mascot, showing a still picture', { error });
}

function Performer({ pose, opening, isBelowFold = false, className }: MascotProps) {
  const stageRef = useRef<HTMLDivElement>(null);
  const pictureRef = useRef<HTMLImageElement>(null);
  const isFamiliar = useTrueAfterHydration(() => familiarPoses.has(pose));
  const [arrival, setArrival] = useState<Arrival>('awaited');
  const isSettled = isFamiliar || arrival === 'settled';
  const isFadingIn = !isSettled && arrival === 'arriving';
  const settle = useCallback(() => {
    familiarPoses.add(pose);
    setArrival('settled');
  }, [pose]);
  const markDrawn = useCallback(() => {
    if (prefersReducedMotion()) settle();
    else setArrival((current) => (current === 'awaited' ? 'arriving' : current));
  }, [settle]);

  useEffect(() => {
    if (!isFadingIn || !stageRef.current) return;
    return fadeInFrameByFrame(stageRef.current, settle);
  }, [isFadingIn, settle]);

  useEffect(() => {
    const stage = stageRef.current;
    const picture = pictureRef.current;
    if (!stage || !picture) return;
    if (prefersReducedMotion() || isOnLightConnection()) {
      showAtOnce(picture);
      return;
    }
    const controller = new AbortController();
    const pickOpening = () =>
      opening === 'entrance' && !isStillHidden(picture) ? undefined : opening;
    const perform = () =>
      void animateMascot({ stage, picture, pickOpening }, pose, controller.signal)
        .then(() => {
          if (!controller.signal.aborted) markDrawn();
        })
        .catch((error: unknown) => {
          if (controller.signal.aborted) return;
          showAtOnce(picture);
          reportStillPicture(error);
        });
    if (isBelowFold) whenInSight(stage, controller.signal, perform);
    else perform();
    return () => controller.abort();
  }, [pose, opening, isBelowFold, markDrawn]);

  return (
    <div
      ref={stageRef}
      aria-hidden
      className={cn(
        'relative w-70 max-w-full touch-manipulation select-none',
        !isSettled && 'opacity-0',
        className,
      )}
    >
      <Image
        ref={pictureRef}
        src={MASCOT_ART[pose]}
        unoptimized
        loading={isBelowFold ? 'lazy' : 'eager'}
        alt=""
        onLoad={markDrawn}
        className={cn('block h-auto w-full', opening === 'entrance' && HIDDEN_UNTIL_ENTRANCE)}
      />
    </div>
  );
}

export function Mascot(props: MascotProps) {
  return <Performer key={props.pose} {...props} />;
}
