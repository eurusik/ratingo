import type { Params } from './move';
import type { StageKey } from './pose';

const SEAT_CLIP = 'inset(-60% -20% var(--mascot-overlap, 0px) -20%)';

export function placeOnStage(
  stage: HTMLElement,
  art: SVGElement,
  { y, squash, front, show }: Params<StageKey>,
): void {
  const isStill = y === 0 && squash === 0;
  const position = `translateY(${(y * 100).toFixed(2)}%)`;
  const stretch = `scale(${(1 + squash * 0.5).toFixed(4)}, ${(1 - squash).toFixed(4)})`;
  art.style.opacity = show === 1 ? '' : String(show);
  art.style.transform = isStill ? '' : `${position} ${stretch}`;
  stage.style.clipPath = front < 0.5 ? SEAT_CLIP : '';
}
