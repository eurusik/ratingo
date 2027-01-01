import { afterNextPaint } from './next-paint';

const REPLACING_CONTENT_OPACITY = 0.4;

interface FadeInOptions {
  duration: number;
  fromOpacity?: number;
}

export function fadeInOncePainted(
  element: HTMLElement,
  { duration, fromOpacity = REPLACING_CONTENT_OPACITY }: FadeInOptions,
): void {
  const animation = element.animate([{ opacity: fromOpacity }, { opacity: 1 }], {
    duration,
    easing: 'ease-out',
  });
  animation.pause();
  void afterNextPaint().then(() => animation.play());
}
