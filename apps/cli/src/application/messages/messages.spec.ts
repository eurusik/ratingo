import * as fc from 'fast-check';

import { explainMisuse, isYes, messagesIn } from './index';

const uk = messagesIn('uk');
const en = messagesIn('en');

describe('messages', () => {
  it('has every text in both languages, in the same shape', () => {
    expect(Object.keys(uk).sort()).toEqual(Object.keys(en).sort());
    for (const [name, text] of Object.entries(uk)) {
      expect(typeof (en as unknown as Record<string, unknown>)[name]).toBe(typeof text);
    }
  });

  it('lists the same commands and options in both help texts', () => {
    const invocations = (help: string) => help.match(/ratingo [a-z]+|--?[a-z-]+/g)?.sort();
    expect(invocations(uk.help)).toEqual(invocations(en.help));
  });

  it('names the next step for every way a command line can be wrong', () => {
    fc.assert(
      fc.property(
        fc.constantFrom(uk, en),
        fc.constantFrom('unknown-command', 'unknown-option', 'extra-word', 'missing-file'),
        fc.string({ minLength: 1 }),
        (messages, kind, word) => {
          const explanation = explainMisuse(messages, { kind, word } as never);
          expect(explanation).toContain('ratingo ');
          if (kind !== 'missing-file') expect(explanation).toContain(word);
        },
      ),
    );
  });

  it('takes yes in the language it speaks and nothing else', () => {
    expect(isYes(uk, ' Так ')).toBe(true);
    expect(isYes(uk, 'y')).toBe(true);
    expect(isYes(en, 'YES')).toBe(true);
    expect(isYes(en, 'так')).toBe(false);
    fc.assert(
      fc.property(fc.string(), (answer) => {
        fc.pre(!['y', 'yes'].includes(answer.trim().toLowerCase()));
        expect(isYes(en, answer)).toBe(false);
      }),
    );
  });
});
