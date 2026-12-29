import { resolveFixesConfig } from './fixes.config';

describe('fixes.config', () => {
  it.each([
    [undefined, true],
    ['', true],
    ['true', true],
    ['false', false],
    [' FALSE ', false],
  ])('reads FIXES_APPLY_ENABLED=%p as keeping our texts: %p', (raw, keepsOurTexts) => {
    expect(resolveFixesConfig({ FIXES_APPLY_ENABLED: raw })).toEqual({ keepsOurTexts });
  });
});
