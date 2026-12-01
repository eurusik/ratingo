import * as fc from 'fast-check';

import { type Look } from '../infrastructure/terminal-look';

export const FULL_LOOK: Look = { decorated: true, colors: 'full', unicode: true };
export const BARE_LOOK: Look = { decorated: true, colors: 'none', unicode: false };
export const UNPAINTED_LOOK: Look = { decorated: true, colors: 'none', unicode: true };

export const anyDecoratedLook = fc.record<Look>({
  decorated: fc.constant(true),
  colors: fc.constantFrom('none', 'basic', 'full'),
  unicode: fc.boolean(),
});

export const shownWord = fc.stringMatching(/^[A-Za-zА-Яа-яіїє0-9:/._-]{1,24}$/);
