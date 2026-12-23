import type { Actor } from './mascot-actor';
import type { MascotOpening } from './pose';
import { startPerformance } from './start-performance';

const MARKUP =
  '<svg viewBox="0 0 10 10" xmlns="http://www.w3.org/2000/svg"><clipPath id="cut"/><g clip-path="url(#cut)"/></svg>';

function setStage(opening?: MascotOpening) {
  const stage = document.createElement('div');
  const picture = document.createElement('img');
  stage.append(picture);
  document.body.replaceChildren(stage);
  const actor: jest.Mocked<Actor> = {
    open: jest.fn(),
    touch: jest.fn(),
    tick: jest.fn(),
    isMoving: false,
  };
  return { stage, picture, pickOpening: () => opening, actor };
}

describe('startPerformance', () => {
  it('swaps the picture for the living art and brings it back', () => {
    const { actor, ...scene } = setStage();

    const stop = startPerformance(scene, MARKUP, () => actor);
    expect(scene.picture.hidden).toBe(true);
    expect(scene.stage.querySelector('svg')).toBeInTheDocument();

    stop();
    expect(scene.picture.hidden).toBe(false);
    expect(scene.stage.querySelector('svg')).toBeNull();
  });

  it('starts at rest when no opening is asked for', () => {
    const { actor, ...scene } = setStage();

    startPerformance(scene, MARKUP, () => actor);

    expect(actor.open).not.toHaveBeenCalled();
  });

  it('plays the opening it is asked for', () => {
    const { actor, ...scene } = setStage('greeting');

    startPerformance(scene, MARKUP, () => actor);

    expect(actor.open).toHaveBeenCalledWith('greeting');
  });

  it('keeps clip paths of two mascots on one page apart', () => {
    const first = setStage();
    startPerformance(first, MARKUP, () => first.actor);
    const firstId = first.stage.querySelector('clipPath')?.id;
    startPerformance(first, MARKUP, () => first.actor);
    const [, second] = first.stage.querySelectorAll('clipPath');

    expect(second.id).not.toBe(firstId);
    expect(second.nextElementSibling).toHaveAttribute('clip-path', `url(#${second.id})`);
  });
});
