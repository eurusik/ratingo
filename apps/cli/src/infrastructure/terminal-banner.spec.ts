import * as fc from 'fast-check';

import { anyDecoratedLook, BARE_LOOK, FULL_LOOK } from '../test-support/looks';
import { withoutStyling } from '../test-support/styling';

import { bannerFrames, fitsWordmark, plainTitle } from './terminal-banner';

const WIDE = 100;
const NARROW = 50;
const anyVersion = fc.option(fc.stringMatching(/^\d{1,2}\.\d{1,2}\.\d{1,2}$/), { nil: null });

const lastFrameOf = (frames: string[][]): string[] => frames[frames.length - 1].map(withoutStyling);

describe('plainTitle', () => {
  it('names the command, with its version when the build knows it', () => {
    expect(plainTitle('2.4.2')).toBe('Ratingo CLI 2.4.2');
    expect(plainTitle(null)).toBe('Ratingo CLI');
  });
});

describe('bannerFrames', () => {
  it('ends on the whole wordmark with the version under it', () => {
    const shown = lastFrameOf(bannerFrames(FULL_LOOK, '2.4.2', WIDE));

    expect(shown).toHaveLength(7);
    expect(shown[0]).toBe('  ██████╗  █████╗ ████████╗██╗███╗   ██╗ ██████╗  ██████╗ ');
    expect(shown[6]).toBe('  CLI 2.4.2');
  });

  it('paints the letters in the accent and their outline in the deeper blue', () => {
    const [firstLine] = bannerFrames(FULL_LOOK, null, WIDE).slice(-1)[0];

    expect(firstLine).toContain('\u001b[38;2;4;133;247m█\u001b[0m');
    expect(firstLine).toContain('\u001b[38;2;3;90;170m╗\u001b[0m');
  });

  it('keeps every frame the same height, so redrawing in place never drifts', () => {
    fc.assert(
      fc.property(anyDecoratedLook, anyVersion, (look, version) => {
        const heights = new Set(bannerFrames(look, version, WIDE).map((frame) => frame.length));
        expect(heights.size).toBe(1);
      }),
    );
  });

  it('only ever adds to what is already shown, left to right', () => {
    const widths = bannerFrames(FULL_LOOK, '2.4.2', WIDE).map(
      (frame) => withoutStyling(frame[0]).length,
    );

    expect(widths).toEqual([...widths].sort((one, other) => one - other));
    expect(new Set(widths).size).toBe(widths.length);
  });

  it('shows the version only once the wordmark is whole', () => {
    const frames = bannerFrames(FULL_LOOK, '2.4.2', WIDE).map((frame) => frame.map(withoutStyling));

    expect(frames.slice(0, -1).every((frame) => frame[6] === '')).toBe(true);
    expect(frames[frames.length - 1][6]).toContain('2.4.2');
  });

  it('never claims a version the build does not know', () => {
    expect(lastFrameOf(bannerFrames(FULL_LOOK, null, WIDE))[6]).toBe('  CLI');
  });

  it.each([
    ['the terminal is too narrow for the wordmark', FULL_LOOK, NARROW, '▶ Ratingo CLI 2.4.2'],
    ['the terminal has no Unicode', BARE_LOOK, WIDE, '> Ratingo CLI 2.4.2'],
  ])('falls back to one line when %s', (_case, look, columns, line) => {
    const frames = bannerFrames(look, '2.4.2', columns);

    expect(frames).toHaveLength(1);
    expect(frames[0].map(withoutStyling)).toEqual([line]);
  });

  it('fits exactly from the width of the wordmark plus its indent', () => {
    expect(fitsWordmark(FULL_LOOK, 58)).toBe(true);
    expect(fitsWordmark(FULL_LOOK, 57)).toBe(false);
  });
});
