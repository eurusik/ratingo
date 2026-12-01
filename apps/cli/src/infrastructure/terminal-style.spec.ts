import * as fc from 'fast-check';

import {
  anyDecoratedLook,
  BARE_LOOK,
  FULL_LOOK,
  shownWord,
  UNPAINTED_LOOK,
} from '../test-support/looks';
import { withoutStyling } from '../test-support/styling';

import { marked, spinning, styledHelp, symbolsOf } from './terminal-style';

describe('marked lines', () => {
  it('never leans on color alone: the mark differs by kind in every look', () => {
    fc.assert(
      fc.property(anyDecoratedLook, shownWord, (look, line) => {
        const marks = (['done', 'step', 'problem'] as const).map((mark) =>
          withoutStyling(marked(look, mark, line)),
        );
        expect(new Set(marks).size).toBe(3);
        for (const shown of marks) expect(shown.endsWith(` ${line}`)).toBe(true);
      }),
    );
  });

  it('keeps the text intact and adds no escape codes when colors are off', () => {
    fc.assert(
      fc.property(fc.boolean(), shownWord, (unicode, line) => {
        const shown = marked({ ...UNPAINTED_LOOK, unicode }, 'done', `${line} ratingo logs`);
        expect(shown).toBe(withoutStyling(shown));
        expect(shown).toContain(`${line} ratingo logs`);
      }),
    );
  });

  it('paints the Ratingo accent on links and on any command to run next', () => {
    const shown = marked(FULL_LOOK, 'problem', 'See ratingo logs or https://ratingo.top');

    expect(shown).toContain('\u001b[38;2;4;133;247mratingo logs\u001b[0m');
    expect(shown).toContain('\u001b[38;2;4;133;247mhttps://ratingo.top\u001b[0m');
    expect(shown.startsWith('\u001b[38;2;219;59;62m✖')).toBe(true);
    expect(marked(FULL_LOOK, 'step', 'Run ratingo uninstall')).toContain(
      '\u001b[38;2;4;133;247mratingo uninstall\u001b[0m',
    );
  });

  it('settles for the terminal’s own colors when it cannot show the palette', () => {
    expect(marked({ ...FULL_LOOK, colors: 'basic' }, 'done', 'Saved')).toBe(
      '\u001b[32m✔\u001b[0m Saved',
    );
  });
});

describe('help', () => {
  const help = 'Ratingo at home\n\nUsage:\n  ratingo start      start it\n  -y, --yes        skip';

  it('styles the help without changing a single word of it', () => {
    fc.assert(
      fc.property(anyDecoratedLook, (look) => {
        const [title, ...rest] = withoutStyling(styledHelp(look, help)).split('\n');
        expect(title.endsWith('Ratingo at home')).toBe(true);
        expect(rest.join('\n')).toBe(help.split('\n').slice(1).join('\n'));
      }),
    );
  });

  it('paints command and option names in the accent', () => {
    const shown = styledHelp(FULL_LOOK, help);

    expect(shown).toContain('\u001b[38;2;4;133;247mratingo start\u001b[0m');
    expect(shown).toContain('\u001b[38;2;4;133;247m-y, --yes\u001b[0m');
  });
});

describe('spinner', () => {
  it('has more than one frame in both alphabets and keeps the label readable', () => {
    expect(symbolsOf(FULL_LOOK).spinner.length).toBeGreaterThan(1);
    expect(symbolsOf(BARE_LOOK).spinner.length).toBeGreaterThan(1);
    expect(spinning(BARE_LOOK, '-', 'Waiting')).toBe('- Waiting');
  });
});
