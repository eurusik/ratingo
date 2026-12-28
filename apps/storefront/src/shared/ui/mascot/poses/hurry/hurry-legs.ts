import { clamp, formatVertex, ramp, type Vertex } from '@/shared/ui/mascot/engine/geometry';
import type { Layer } from '@/shared/ui/mascot/engine/pose';
import {
  findPart,
  setShown,
  writeAttribute,
  writeNumber,
} from '@/shared/ui/mascot/engine/svg-part';
import { FAR_LEG, NEAR_LEG } from './hurry-leg-drawings';
import { createFlow, unflatten } from './hurry-leg-flow';
import { drawHip, drawInstep } from './hurry-leg-joints';
import { closeSmoothly, drawTaper } from './hurry-leg-outline';
import type { HurryKey } from './hurry-params';

const LEGS = {
  near: { drawings: NEAR_LEG, phase: 0 },
  far: { drawings: FAR_LEG, phase: 0.5 },
};

const SOLE_LINE = 26;

const SOLE_HEIGHT = { hidden: 12, full: 36 };

const TOE_WIDTH = 22;

const TOE_LENGTH = { hidden: 58, full: 74 };

const FULL_CREASE_WIDTH = 25;

function drawToe(toe: readonly Vertex[]): string {
  const length = Math.hypot(toe[2][0] - toe[0][0], toe[2][1] - toe[0][1]);
  const width = TOE_WIDTH * ramp(TOE_LENGTH.hidden, TOE_LENGTH.full, length);
  return width > 0 ? drawTaper(toe, width) : '';
}

export function createLeg(art: Element, side: keyof typeof LEGS): Layer<HurryKey> {
  const { drawings, phase } = LEGS[side];
  const flow = createFlow(drawings);
  const [halo, ink, fur, foot, lines, sole] = ['Halo', 'Ink', 'Fur', 'Foot', 'Lines', 'Sole'].map(
    (part) => findPart(art, `${side}${part}`),
  );
  return {
    draw({ walk, bob }) {
      const leg = unflatten(flow(walk + phase), drawings[0]);
      const hip =
        side === 'near'
          ? drawHip(leg.limb, bob, leg.crease[0], clamp(leg.creaseWidth / FULL_CREASE_WIDTH))
          : { fillets: '', crease: '' };
      const limbPath = closeSmoothly(leg.limb) + hip.fillets;
      const footPath = closeSmoothly(leg.foot);
      writeAttribute(halo, 'd', limbPath + footPath);
      writeAttribute(ink, 'd', limbPath + footPath);
      writeAttribute(fur, 'd', limbPath);
      writeAttribute(foot, 'd', footPath);
      writeAttribute(
        lines,
        'd',
        [
          drawToe(leg.toes.slice(0, 3)),
          drawToe(leg.toes.slice(3)),
          drawInstep(leg.limb, leg.foot, leg.instep[0]),
          hip.crease,
        ].join(''),
      );
      const soleShown = ramp(SOLE_HEIGHT.hidden, SOLE_HEIGHT.full, leg.soleHeight);
      setShown(sole, soleShown > 0);
      writeAttribute(sole, 'opacity', soleShown.toFixed(2));
      writeNumber(sole, 'rx', Math.max(0, leg.soleLength));
      writeNumber(sole, 'ry', Math.max(0, leg.soleHeight));
      writeNumber(sole, 'stroke-width', Math.max(0, Math.min(SOLE_LINE, leg.soleHeight)));
      writeAttribute(
        sole,
        'transform',
        `translate(${formatVertex([leg.sole[0], leg.sole[1] + bob])}) rotate(${(leg.pitch - 10).toFixed(2)})`,
      );
      for (const part of [halo, ink, fur, foot, lines]) {
        writeAttribute(part, 'transform', `translate(0 ${bob.toFixed(1)})`);
      }
    },
  };
}
