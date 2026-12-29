import { readFileSync } from 'node:fs';
import path from 'node:path';
import type { MascotActor } from '../engine/mascot-actor';
import type { Move } from '../engine/move';
import { createArt } from '../engine/mount-art';
import { createBoxMascot } from './box/box-mascot';
import { BOX_MOVES } from './box/box-moves';
import { createCalmMascot } from './calm/calm-mascot';
import { CALM_MOVES } from './calm/calm-moves';
import { createCountingMascot } from './count/count-mascot';
import { COUNT_MOVES } from './count/count-moves';
import { createCuriousMascot } from './curious/curious-mascot';
import { CURIOUS_MOVES } from './curious/curious-moves';
import { createDreamingMascot } from './dream/dream-mascot';
import { DREAM_MOVES } from './dream/dream-moves';
import { createGrumpyMascot } from './grumpy/grumpy-mascot';
import { GRUMPY_MOVES } from './grumpy/grumpy-moves';
import { createHurryingMascot } from './hurry/hurry-mascot';
import { HURRY_MOVES } from './hurry/hurry-moves';
import { createJoyfulMascot } from './joy/joy-mascot';
import { JOY_MOVES } from './joy/joy-moves';
import { createOfflineMascot } from './offline/offline-mascot';
import { OFFLINE_MOVES } from './offline/offline-moves';
import { createPlaneMascot } from './plane/plane-mascot';
import { PLANE_MOVES } from './plane/plane-moves';
import { THROW_ARM } from './plane/plane-params';
import { createSearchMascot } from './search/search-mascot';
import { SEARCH_MOVES } from './search/search-moves';
import { createSleepingMascot } from './sleep/sleep-mascot';
import { SLEEP_MOVES } from './sleep/sleep-moves';
import { createStampMascot } from './stamp/stamp-mascot';
import { STAMP_MOVES } from './stamp/stamp-moves';
import { createStarMascot } from './star/star-mascot';
import { STAR_MOVES } from './star/star-moves';
import { createWavingMascot } from './wave/wave-mascot';
import { WAVE_MOVES } from './wave/wave-moves';
import { createWritingMascot } from './write/write-mascot';
import { WRITE_MOVES } from './write/write-moves';

const FRAME = 1 / 60;
const CAST = {
  box: { create: createBoxMascot, moves: BOX_MOVES },
  calm: { create: createCalmMascot, moves: CALM_MOVES },
  count: { create: createCountingMascot, moves: COUNT_MOVES },
  curious: { create: createCuriousMascot, moves: CURIOUS_MOVES },
  dream: { create: createDreamingMascot, moves: DREAM_MOVES },
  grumpy: { create: createGrumpyMascot, moves: GRUMPY_MOVES },
  hurry: { create: createHurryingMascot, moves: HURRY_MOVES },
  joy: { create: createJoyfulMascot, moves: JOY_MOVES },
  offline: { create: createOfflineMascot, moves: OFFLINE_MOVES },
  plane: { create: createPlaneMascot, moves: PLANE_MOVES },
  search: { create: createSearchMascot, moves: SEARCH_MOVES },
  sleep: { create: createSleepingMascot, moves: SLEEP_MOVES },
  stamp: { create: createStampMascot, moves: STAMP_MOVES },
  star: { create: createStarMascot, moves: STAR_MOVES },
  wave: { create: createWavingMascot, moves: WAVE_MOVES },
  write: { create: createWritingMascot, moves: WRITE_MOVES },
} as const;
type PoseName = keyof typeof CAST;

const readArt = (pose: PoseName) =>
  readFileSync(path.join(__dirname, '..', 'art', `${pose}.svg`), 'utf8');

function stagePose(pose: PoseName) {
  const stage = document.createElement('div');
  const art = createArt(readArt(pose));
  const actor = CAST[pose].create(stage, art, () => 0.5) as MascotActor<string>;
  return { stage, art, actor };
}

function run(actor: MascotActor<string>, seconds: number) {
  for (let frame = 0; frame < seconds / FRAME; frame += 1) actor.tick(FRAME);
}

const brokenValues = (art: Element) =>
  Array.from(art.querySelectorAll('*'))
    .flatMap((element) => Array.from(element.attributes, ({ value }) => value))
    .filter((value) => /NaN|undefined|Infinity/.test(value));

const everyMove = (Object.keys(CAST) as PoseName[]).flatMap((pose) =>
  Object.entries(CAST[pose].moves).map(
    ([name, move]) => [pose, name, move as unknown as Move<string>] as const,
  ),
);

describe('mascot moves', () => {
  it.each(everyMove)('%s returns to rest after %s', (pose, name, move) => {
    const lastTarget = new Map<string, number>();
    const inOrder = [...move.tweens].sort((a, b) => a.at - b.at);
    for (const { key, to } of inOrder) lastTarget.set(key, to);
    const rest: Record<string, number> = {
      blink: pose === 'sleep' ? 1 : 0,
      show: 1,
      front: 1,
      lid: 0.5,
      doubt: pose === 'offline' ? -0.14 : 0,
      sweep: 1,
      paper: name === 'takeBlueTicket' ? 1 : 0,
      tongue: pose === 'write' ? 1 : 0,
      throwArm: THROW_ARM.resting,
      released: 1,
      flight: 1,
    };

    for (const [key, to] of lastTarget) {
      expect([key, to]).toEqual([key, rest[key] ?? 0]);
    }
  });

  it.each(everyMove)('%s draws valid outlines during %s', (pose, _name, move) => {
    const { actor, art } = stagePose(pose);
    actor.perform(move);

    run(actor, move.length / 2);

    expect(brokenValues(art)).toEqual([]);
  });
});

describe('still picture', () => {
  it.each(Object.keys(CAST) as PoseName[])('has the eyes of %s drawn', (pose) => {
    const eyes = Array.from(createArt(readArt(pose)).querySelectorAll('[data-part="eye"]'));

    const empty = eyes.filter((eye) => !eye.querySelector('[d]'));

    expect(empty).toEqual([]);
  });
});

describe('mascot with a paper plane', () => {
  it('has its arms and the plane drawn in the still picture', () => {
    const picture = createArt(readArt('plane'));

    const outlines = ['throwArm', 'restArm', 'farHand', 'restHand', 'far'].map((part) =>
      picture.querySelector(`[data-part="${part}"] [d^="M"]`),
    );

    expect(outlines).not.toContain(null);
  });

  it('starts from the still picture without a jump', () => {
    const picture = createArt(readArt('plane'));
    const { art } = stagePose('plane');
    const placesOf = (root: Element) =>
      ['farHand', 'restHand', 'far'].map((part) =>
        root
          .querySelector(`[data-part="${part}"]`)
          ?.getAttribute('transform')
          ?.match(/-?[\d.]+/g)
          ?.map(Number),
      );

    expect(placesOf(art)).toEqual(placesOf(picture));
  });
});

describe('mascot with a stamp', () => {
  const HELD_PARTS = ['stampBody', 'stampNeck', 'leftPalm', 'rightPalm'];
  const STEP = 0.1;

  it('starts from the still picture without a jump', () => {
    const outlinesOf = (root: Element) =>
      HELD_PARTS.map((part) =>
        root
          .querySelector(`[data-part="${part}"]`)
          ?.getAttribute('d')
          ?.match(/-?[\d.]+/g)
          ?.map(Number),
      );
    const still = outlinesOf(createArt(readArt('stamp')));

    const live = outlinesOf(stagePose('stamp').art);

    expect(live).toEqual(
      still.map((outline) => outline?.map((value): unknown => expect.closeTo(value, 0))),
    );
  });

  it.each(['tidy', 'pat'] as const)('draws valid outlines all the way through %s', (name) => {
    const { actor, art } = stagePose('stamp');
    const broken: string[] = [];
    actor.perform(STAMP_MOVES[name] as unknown as Move<string>);

    for (let seconds = 0; seconds < STAMP_MOVES[name].length; seconds += STEP) {
      actor.tick(STEP);
      broken.push(...brokenValues(art));
    }

    expect(broken).toEqual([]);
  });
});

describe('mascot openings', () => {
  it('does not start another move right after the greeting', () => {
    const { actor } = stagePose('curious');
    const perform = jest.spyOn(actor, 'perform');

    actor.open('greeting');
    run(actor, CURIOUS_MOVES.checkBucket.busyFor + 1);

    const gags: unknown[] = [CURIOUS_MOVES.lookAround, CURIOUS_MOVES.peekIntoBucket];
    expect(perform.mock.calls.filter(([move]) => gags.includes(move))).toEqual([]);
  });
});

describe('grumpy mascot', () => {
  it('thumps only its tail', () => {
    const { actor, art } = stagePose('grumpy');
    const thumpedKeys = new Set(GRUMPY_MOVES.thumpTail.tweens.map(({ key }) => key));
    const tail = art.querySelector('[data-part="tail"]');
    const before = tail?.getAttribute('transform');

    actor.perform(GRUMPY_MOVES.thumpTail as unknown as Move<string>);
    run(actor, 0.35);

    expect([...thumpedKeys]).toEqual(['tail']);
    expect(tail?.getAttribute('transform')).not.toBe(before);
  });
});

describe('walking mascot', () => {
  it('has its legs drawn in the still picture', () => {
    const picture = createArt(readArt('hurry'));

    const feet = ['nearFoot', 'farFoot'].map((part) =>
      picture.querySelector(`[data-part="${part}"]`)?.getAttribute('d'),
    );

    expect(feet).toEqual([expect.stringMatching(/^M/), expect.stringMatching(/^M/)]);
  });

  it('starts from the still picture without a jump', () => {
    const { art } = stagePose('hurry');

    const turns = Array.from(art.querySelectorAll('[data-part="tail"]'), (tail) =>
      tail.getAttribute('transform'),
    );

    expect(turns).toEqual(turns.map(() => expect.stringMatching(/^rotate\(-?0\.00 /)));
  });

  it('draws valid outlines through the whole walk', () => {
    const { actor, art } = stagePose('hurry');
    const broken: string[] = [];

    for (let seconds = 0; seconds < 1.3; seconds += FRAME) {
      actor.tick(FRAME);
      broken.push(...brokenValues(art));
    }

    expect(broken).toEqual([]);
  });

  it('swaps its feet every half of the step', () => {
    const { actor, art } = stagePose('hurry');
    const footX = (side: string) =>
      parseFloat(art.querySelector(`[data-part="${side}Foot"]`)?.getAttribute('d')?.slice(1) ?? '');
    const nearLeads = footX('near') > footX('far');

    run(actor, 0.6);

    expect(nearLeads).toBe(true);
    expect(footX('near')).toBeLessThan(footX('far'));
  });
});

describe('touching the mascot', () => {
  it('does not restart a move that is still playing', () => {
    const { actor } = stagePose('grumpy');
    const perform = jest.spyOn(actor, 'perform');

    actor.touch();
    run(actor, 0.5);
    actor.touch();

    expect(perform).toHaveBeenCalledTimes(1);
  });

  it('makes the sleeping one grumble on the third touch in a row', () => {
    const { actor } = stagePose('sleep');
    const perform = jest.spyOn(actor, 'perform');

    actor.touch();
    actor.touch();
    actor.touch();

    expect(perform).toHaveBeenLastCalledWith(SLEEP_MOVES.grumble);
  });
});
