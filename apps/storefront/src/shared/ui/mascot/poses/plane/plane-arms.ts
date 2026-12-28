import {
  lerp,
  mixVertex,
  ramp,
  rotateAround,
  type Vertex,
} from '@/shared/ui/mascot/engine/geometry';
import type { Params } from '@/shared/ui/mascot/engine/move';
import { findPart, findParts } from '@/shared/ui/mascot/engine/svg-part';
import { RAISED_ARM, REST_ARM_DRAWINGS, THROW_ARM_DRAWINGS } from './arm-drawings';
import { DrawnArm, type WristPlace } from './drawn-arm';
import {
  CARRYING,
  EXTRACTING,
  GRASPING,
  HOLDING,
  LOWERED,
  OPEN,
  PINCHING,
  PLANTED,
  RESTING,
  STARTING,
} from './hand-forms';
import { LetterEnvelope } from './letter-envelope';
import { MorphingHand } from './morphing-hand';
import { REST_ARM, THROW_ARM, type PlaneKey } from './plane-params';
import { bodySkin } from './plane-skin';

const FIST_FORMS = [HOLDING, HOLDING, OPEN, LOWERED, RESTING, STARTING, PINCHING, EXTRACTING];

const PALM_FORMS = [PLANTED, GRASPING, CARRYING, CARRYING];

const ELBOW: Vertex = [2330, 1330];

const PALM_REACH = 80;

const PINCHES_FROM_WRIST: readonly Vertex[] = [
  [-192, 45],
  [-275, -47],
  [-249, -82],
];

function palmOf([x, y]: Vertex, degrees: number): Vertex {
  const angle = (degrees * Math.PI) / 180;
  return [x + PALM_REACH * Math.cos(angle), y + PALM_REACH * Math.sin(angle)];
}

function pinchAt([x, y]: Vertex, arm: number): Vertex {
  const at = Math.min(Math.max(arm - THROW_ARM.reaching, 0), PINCHES_FROM_WRIST.length - 1);
  const from = Math.min(Math.floor(at), PINCHES_FROM_WRIST.length - 2);
  const [right, below] = mixVertex(
    PINCHES_FROM_WRIST[from],
    PINCHES_FROM_WRIST[from + 1],
    at - from,
  );
  return [x + right, y + below];
}

function waved({ wrist, hand }: WristPlace, tilt: number): WristPlace {
  const point = { x: wrist[0], y: wrist[1] };
  rotateAround(point, tilt, ELBOW[0], ELBOW[1]);
  return { wrist: [point.x, point.y], hand: hand + tilt };
}

function bendShoulder(params: Params<PlaneKey>, [x, y]: Vertex, share: number): Vertex {
  const weights = bodySkin.weigh(x, y);
  const nearRoot = 1 - ramp(0, 0.2, share);
  const point = { x, y };
  bodySkin.bend(params, { ...weights, earL: 0, earR: 0, head: weights.head * nearRoot }, point);
  return [point.x, point.y];
}

function createThrowArm(art: Element) {
  const throwArm = new DrawnArm(
    findPart(art, 'throwArm'),
    findParts(art, 'throwRim'),
    THROW_ARM_DRAWINGS,
    {
      root: 0.09,
      armpit: (at) => 0.6 * ramp(THROW_ARM.lowered, THROW_ARM.lowered + 0.25, at),
      creaseJoint: 13,
      creaseJoined: (at) => 1 - ramp(THROW_ARM.resting - 0.4, THROW_ARM.resting, at),
      crossedByPaw: (at) =>
        ramp(THROW_ARM.reaching, THROW_ARM.reaching + 0.25, at) *
        (1 - ramp(THROW_ARM.pulling - 0.35, THROW_ARM.pulling, at)),
    },
    RAISED_ARM,
  );
  const throwHand = new MorphingHand(
    [...findParts(art, 'farHand'), ...findParts(art, 'nearHand')],
    findParts(art, 'throwPalm'),
    FIST_FORMS,
    THROW_ARM.aiming,
  );

  return (params: Params<PlaneKey>): WristPlace => {
    const place = throwArm.draw(
      {
        at: params.throwArm,
        raised: params.wave,
        move: (resting) => waved(resting, params.waveTilt),
        paw: throwHand.outlineAt(params.throwArm),
      },
      (point, share) => bendShoulder(params, point, share),
    );
    throwHand.draw(place.wrist, place.hand, params.throwArm);
    return place;
  };
}

function createRestArm(art: Element) {
  const restArm = new DrawnArm(
    findPart(art, 'restArm'),
    findParts(art, 'restRim'),
    REST_ARM_DRAWINGS,
    {
      root: 0.15,
      armpit: (at) => lerp(0.22, 0.62, ramp(REST_ARM.grasping, REST_ARM.carrying, at)),
      creaseJoint: 10,
      creaseJoined: () => 1,
      crossedByPaw: () => 0,
    },
  );
  const restHand = new MorphingHand(
    findParts(art, 'restHand'),
    findParts(art, 'restPalm'),
    PALM_FORMS,
  );

  return (params: Params<PlaneKey>): WristPlace => {
    const place = restArm.draw(
      {
        at: params.restArm,
        raised: 0,
        move: (resting) => resting,
        paw: restHand.outlineAt(params.restArm),
      },
      (point, share) => bendShoulder(params, point, share),
    );
    restHand.draw(place.wrist, place.hand, params.restArm);
    return place;
  };
}

export function createArms(art: Element): (params: Params<PlaneKey>) => WristPlace {
  const drawThrowArm = createThrowArm(art);
  const drawRestArm = createRestArm(art);
  const envelope = new LetterEnvelope(findPart(art, 'envelope'), findPart(art, 'envelopeRim'));

  return (params) => {
    const resting = drawRestArm(params);
    const throwing = drawThrowArm(params);
    envelope.draw({
      palm: palmOf(resting.wrist, resting.hand),
      at: params.restArm,
      flap: params.flap,
      grab: params.grab,
      pinch: pinchAt(throwing.wrist, params.throwArm),
    });
    return throwing;
  };
}
