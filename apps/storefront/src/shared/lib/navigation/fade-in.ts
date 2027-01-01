import { afterNextPaint } from './next-paint';

interface FadeInOptions {
  duration: number;
  fromOpacity?: number;
}

export function fadeInOncePainted(
  element: HTMLElement,
  { duration, fromOpacity = 0 }: FadeInOptions,
): void {
  const animation = element.animate([{ opacity: fromOpacity }, { opacity: 1 }], {
    duration,
    easing: 'ease-out',
  });
  animation.pause();
  void afterNextPaint().then(() => animation.play());
}
