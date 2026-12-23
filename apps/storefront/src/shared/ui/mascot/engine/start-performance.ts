import type { CreateActor } from './mascot-actor';
import { createArt } from './mount-art';
import type { MascotOpening } from './pose';
import { runWhileVisible } from './visible-clock';

export interface MascotStage {
  stage: HTMLElement;
  picture: HTMLElement;
  pickOpening: () => MascotOpening | undefined;
}

export function startPerformance(
  { stage, picture, pickOpening }: MascotStage,
  markup: string,
  createActor: CreateActor,
): () => void {
  const art = createArt(markup);
  const actor = createActor(stage, art);
  const opening = pickOpening();
  if (opening) actor.open(opening);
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
