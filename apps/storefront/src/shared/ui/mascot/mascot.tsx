'use client';

import { useCallback, useEffect, useRef, useState, type AnimationEvent } from 'react';
import Image from 'next/image';
import { cn } from '@ratingo/web-core/lib';
import { isOnLightConnection, prefersReducedMotion, useTrueAfterHydration } from '@/shared/lib';
import { animateMascot } from './animate-mascot';
import type { MascotOpening } from './engine/pose';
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

const ARRIVAL_LOOK: Record<Arrival, string | undefined> = {
  awaited: 'opacity-0',
  arriving: 'animate-fade-in motion-reduce:animate-none',
  settled: undefined,
};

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
  const markDrawn = useCallback(
    () => setArrival((current) => (current === 'awaited' ? 'arriving' : current)),
    [],
  );
  const settle = ({ target, currentTarget }: AnimationEvent) => {
    if (target !== currentTarget) return;
    familiarPoses.add(pose);
    setArrival('settled');
  };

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
      onAnimationEnd={settle}
      className={cn(
        'relative w-70 max-w-full touch-manipulation select-none',
        ARRIVAL_LOOK[isFamiliar ? 'settled' : arrival],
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
