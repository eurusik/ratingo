import type { CreateActor } from './mascot-actor';
import { createArt } from './mount-art';
import { runWhileVisible } from './visible-clock';

export interface MascotStage {
  stage: HTMLElement;
  picture: HTMLElement;
  shouldEnter: () => boolean;
}

export function startPerformance(
  { stage, picture, shouldEnter }: MascotStage,
  markup: string,
  createActor: CreateActor,
): () => void {
  const art = createArt(markup);
  const actor = createActor(stage, art);
  if (shouldEnter()) actor.enter();
  stage.append(art);
  picture.hidden = true;

  const stopClock = runWhileVisible(stage, actor);
  const touch = () => actor.touch();
  stage.addEventListener('click', touch);

  return () => {
    stopClock();
    stage.removeEventListener('click', touch);
    stage.style.clipPath = '';
    art.remove();
    picture.hidden = false;
  };
}
