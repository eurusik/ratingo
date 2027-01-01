'use client';

import {
  useCallback,
  useEffect,
  useEffectEvent,
  useLayoutEffect,
  useRef,
  useState,
  type RefObject,
} from 'react';
import { Modal } from '@heroui/react';
import { DismissOnSystemBack, ViewportBottomFill, isBackShownByBrowser } from '@ratingo/ui/overlay';
import { cn } from '@ratingo/web-core/lib';
import { interpolate, useTranslation } from '@/shared/i18n';
import { useMediaQuery } from '@/shared/lib';
import { indexOfStill, type TitleStill } from '@/pages/media-details/model/stills/stills';
import { playClosing, playOpening } from './still-flight';
import { attachStillGestures, type StillGestures } from './still-gestures';
import { revealStillFrame } from './still-frames';
import { pictureIn, StillSlide } from './still-slide';
import { useSlideScroll } from './use-slide-scroll';
import { ViewerBars } from './viewer-bars';

type Phase = 'opening' | 'open' | 'closing';

const MOUSE_MEDIA_QUERY = '(pointer: fine)';
export interface StillViewerProps {
  stills: readonly TitleStill[];
  total: number;
  title: string;
  startPath: string;
  previewSizes: string;
  findFrame: (path: string) => HTMLElement | undefined;
  onClose: () => void;
}

interface ViewerStageProps extends StillViewerProps {
  requestCloseRef: RefObject<() => void>;
}

function ViewerStage({
  stills,
  total,
  startPath,
  previewSizes,
  findFrame,
  onClose,
  requestCloseRef,
}: ViewerStageProps) {
  const { dict } = useTranslation();
  const [path, setPath] = useState(startPath);
  const [phase, setPhase] = useState<Phase>('opening');
  const [areBarsWanted, setAreBarsWanted] = useState(true);
  const [isPulled, setIsPulled] = useState(false);
  const [isZoomed, setIsZoomed] = useState(false);
  const hasMouse = useMediaQuery(MOUSE_MEDIA_QUERY);
  const stage = useRef<HTMLDivElement>(null);
  const curtain = useRef<HTMLDivElement>(null);
  const bars = useRef<HTMLDivElement>(null);
  const scroller = useRef<HTMLUListElement>(null);
  const gestures = useRef<StillGestures | null>(null);
  const index = indexOfStill(stills, path);
  const areBarsShown = hasMouse || (areBarsWanted && !isPulled);

  const showIndex = useCallback(
    (next: number) => {
      const still = stills[next];
      if (!still) return;
      gestures.current?.reset();
      setPath(still.path);
    },
    [stills],
  );
  const { goTo, goBy } = useSlideScroll({
    scrollerRef: scroller,
    index,
    count: stills.length,
    onIndexChange: showIndex,
  });

  const currentPicture = useEffectEvent(() => pictureIn(scroller.current?.children[index]));

  const flightParts = (frame: HTMLElement | undefined) => {
    if (!stage.current || !curtain.current || !bars.current) return undefined;
    return {
      stage: stage.current,
      picture: pictureIn(scroller.current?.children[index]),
      curtain: curtain.current,
      bars: bars.current,
      frame,
    };
  };

  const close = async () => {
    if (phase === 'closing') return;
    setPhase('closing');
    if (isBackShownByBrowser()) {
      onClose();
      return;
    }
    const parts = flightParts(revealStillFrame(findFrame(path)));
    if (parts) await playClosing(parts);
    onClose();
  };
  const closeFromGesture = useEffectEvent(() => void close());

  useLayoutEffect(() => {
    requestCloseRef.current = () => void close();
  });

  const open = useEffectEvent(async () => {
    const parts = flightParts(findFrame(path));
    if (parts) await playOpening(parts);
  });

  useLayoutEffect(() => {
    let isCancelled = false;
    void open().then(() => {
      if (!isCancelled) setPhase((current) => (current === 'opening' ? 'open' : current));
    });
    return () => {
      isCancelled = true;
    };
  }, []);

  const hideFrame = useEffectEvent(() => {
    const frame = findFrame(path);
    if (!frame) return undefined;
    frame.style.visibility = 'hidden';
    return () => {
      frame.style.visibility = '';
    };
  });

  useLayoutEffect(() => hideFrame(), [path]);

  useEffect(() => {
    if (phase !== 'open' || !scroller.current || !curtain.current) return;
    const attached = attachStillGestures({
      scroller: scroller.current,
      curtain: curtain.current,
      findPicture: () => currentPicture(),
      onTap: () => setAreBarsWanted((isWanted) => !isWanted),
      onPullStart: () => setIsPulled(true),
      onPullEnd: () => setIsPulled(false),
      onZoomChange: setIsZoomed,
      onClose: () => closeFromGesture(),
    });
    gestures.current = attached;
    return () => {
      gestures.current = null;
      attached.detach();
    };
  }, [phase]);

  const moveByKey = useEffectEvent((event: KeyboardEvent) => {
    const moves: Partial<Record<string, () => void>> = {
      ArrowLeft: () => goBy(-1),
      ArrowRight: () => goBy(1),
      Home: () => goTo(0),
      End: () => goTo(stills.length - 1),
    };
    const move = moves[event.key];
    if (!move || event.defaultPrevented || phase !== 'open') return;
    event.preventDefault();
    gestures.current?.reset();
    move();
  });

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => moveByKey(event);
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const step = (by: number) => {
    gestures.current?.reset();
    goBy(by);
  };

  return (
    <div
      ref={stage}
      className={cn('absolute inset-0 text-white', phase !== 'open' && 'pointer-events-none')}
    >
      <DismissOnSystemBack onBack={() => void close()} backSteps={phase === 'closing' ? 0 : 1} />
      <div ref={curtain} aria-hidden className="absolute inset-0 bg-black" />
      <ul
        ref={scroller}
        className="absolute inset-0 scrollbar-none flex touch-pan-x snap-x snap-mandatory overflow-x-auto overflow-y-hidden overscroll-contain data-zoomed:touch-none data-zoomed:overflow-x-hidden"
      >
        {stills.map((still, position) => (
          <StillSlide
            key={still.path}
            still={still}
            description={interpolate(dict.details.stills.description, {
              number: position + 1,
              total,
            })}
            previewSizes={previewSizes}
            isCurrent={position === index}
            isNear={Math.abs(position - index) <= 1}
            isZoomed={isZoomed && position === index}
          />
        ))}
      </ul>
      <div ref={bars} className="pointer-events-none absolute inset-0">
        <ViewerBars
          isShown={areBarsShown}
          index={index}
          lastIndex={stills.length - 1}
          total={total}
          onStep={step}
          onClose={() => void close()}
        />
      </div>
    </div>
  );
}

export function StillViewer(props: StillViewerProps) {
  const { dict } = useTranslation();
  const requestCloseRef = useRef(() => {});

  return (
    <Modal.Backdrop
      isOpen
      onOpenChange={(isOpen) => !isOpen && requestCloseRef.current()}
      variant="transparent"
      className="animate-none!"
    >
      <Modal.Container size="full" className="animate-none! sm:w-full">
        <Modal.Dialog
          aria-label={interpolate(dict.details.stills.viewer, { title: props.title })}
          className="h-full max-w-none rounded-none bg-transparent p-0 shadow-none"
        >
          <ViewportBottomFill tone="backdrop" />
          <ViewerStage {...props} requestCloseRef={requestCloseRef} />
        </Modal.Dialog>
      </Modal.Container>
    </Modal.Backdrop>
  );
}
