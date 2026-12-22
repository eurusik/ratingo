'use client';

import { useEffect, useRef } from 'react';
import { BRAND_NAME, HOME_ROUTE } from '@/shared/config';
import { LAUNCH_MARK_SIZE, whenLaunchReady } from '@/shared/lib';
import { BrandIcon } from '@/shared/ui';
import { landOnHeader, markLaunched } from './launch-handoff';
import { isLaunchIntroExpected, playLaunchIntro } from './launch-intro';
import { GIVE_UP_MS, LAUNCH_SCREEN_STYLE, STANDALONE_DISPLAY } from './launch-screen-style';

const CALM_FRAME_MS = 50;
const CALM_FRAMES_TO_RELEASE = 3;
const LONGEST_HOLD_MS = 2500;

function whenMainThreadCalm(onCalm: () => void): () => void {
  let frame = 0;
  let calmFrames = 0;
  let previousFrameAt = performance.now();
  const watchFrame = (frameAt: number) => {
    calmFrames = frameAt - previousFrameAt < CALM_FRAME_MS ? calmFrames + 1 : 0;
    previousFrameAt = frameAt;
    if (calmFrames >= CALM_FRAMES_TO_RELEASE) onCalm();
    else frame = requestAnimationFrame(watchFrame);
  };
  frame = requestAnimationFrame(watchFrame);
  return () => cancelAnimationFrame(frame);
}

function whenStartPageReady(onReady: () => void): () => void {
  if (window.location.pathname !== HOME_ROUTE) {
    onReady();
    return () => {};
  }
  return whenLaunchReady(onReady);
}

function holdUntilPageSettles(onRelease: () => void): () => void {
  let stopWatchingFrames = () => {};
  const stop = () => {
    clearTimeout(holdLimit);
    stopWaitingForPage();
    stopWatchingFrames();
  };
  const release = () => {
    stop();
    onRelease();
  };
  const holdLimit = setTimeout(release, Math.max(0, LONGEST_HOLD_MS - performance.now()));
  const stopWaitingForPage = whenStartPageReady(() => {
    stopWatchingFrames = whenMainThreadCalm(release);
  });
  return stop;
}

function holdForIntro(screen: HTMLElement, onRelease: () => void): () => void {
  const intro = new AbortController();
  let stopHolding = () => {};
  const pageSettled = new Promise<void>((resolve) => {
    stopHolding = holdUntilPageSettles(resolve);
  });
  void Promise.all([playLaunchIntro(screen, intro.signal), pageSettled]).then(() => {
    if (!intro.signal.aborted) onRelease();
  });
  return () => {
    intro.abort();
    stopHolding();
  };
}

export function LaunchScreen() {
  const screenRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const screen = screenRef.current;
    const isStandalone = window.matchMedia(STANDALONE_DISPLAY).matches;
    if (!screen || !isStandalone || performance.now() >= GIVE_UP_MS) return markLaunched();
    document.documentElement.dataset.launchActive = '';
    let isCancelled = false;
    const land = () => void landOnHeader(screen, () => isCancelled);
    const stopHolding = isLaunchIntroExpected()
      ? holdForIntro(screen, land)
      : holdUntilPageSettles(land);
    return () => {
      isCancelled = true;
      stopHolding();
    };
  }, []);

  return (
    <>
      <div data-launch-cover aria-hidden />
      <div ref={screenRef} data-launch-screen data-theme="dark" aria-hidden>
        <style>{LAUNCH_SCREEN_STYLE}</style>
        <div data-launch-backdrop />
        <div data-launch-label translate="no">
          {BRAND_NAME}
        </div>
        <div data-launch-lockup>
          <span data-launch-tile>
            <BrandIcon size={LAUNCH_MARK_SIZE} />
          </span>
          <span data-launch-word translate="no">
            {BRAND_NAME}
          </span>
        </div>
      </div>
    </>
  );
}
