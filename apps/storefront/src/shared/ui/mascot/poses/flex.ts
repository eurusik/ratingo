import type { FlexRange } from '../engine/contour';

const FULL_TURN_EACH_WAY = [5, -5];

export const FLEX = {
  breath: { grain: 1 / 26, reach: [1] },
  headBreath: { grain: 1 / 18, reach: [1] },
  head: { grain: 0.025, reach: FULL_TURN_EACH_WAY },
  tail: { grain: 0.04, reach: [5] },
  ear: { grain: 0.1, reach: [8] },
  arm: { grain: 0.04, reach: [-5, -15, -20, 8] },
  paw: { grain: 0.04, reach: [-6] },
  fur: { grain: 0.1, reach: [6] },
  frown: { grain: 0.025, reach: [1] },
  lean: { grain: 0.01, reach: [1] },
  nod: { grain: 0.01, reach: [1] },
  mouth: { grain: 0.015, reach: [1] },
  pull: { grain: 0.006, reach: [1] },
  dig: { grain: 0.025, reach: [1] },
  stir: { grain: 0.015, reach: [1] },
  rock: { grain: 0.025, reach: [1] },
} satisfies Record<string, FlexRange>;
