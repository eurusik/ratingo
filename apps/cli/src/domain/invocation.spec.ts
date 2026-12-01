import * as fc from 'fast-check';

import { parseInvocation } from './invocation';

const NO_OPTIONS = { assumeYes: false, noInput: false, quiet: false };
const WORDLESS = ['start', 'stop', 'update', 'status', 'logs', 'version', 'uninstall'] as const;
const KNOWN_OPTIONS = ['-y', '--yes', '--no-input', '-q', '--quiet'];
const plainWord = fc.stringMatching(/^[a-z0-9][a-z0-9._/-]{0,12}$/);

describe('parseInvocation', () => {
  it.each(WORDLESS)('reads %s', (kind) => {
    expect(parseInvocation([kind])).toEqual({ ok: true, command: { kind }, options: NO_OPTIONS });
  });

  it('shows the help when nothing is asked, and when help is asked anywhere', () => {
    expect(parseInvocation([])).toMatchObject({ ok: true, command: { kind: 'help' } });
    expect(parseInvocation(['backup', '--help'])).toMatchObject({ command: { kind: 'help' } });
    expect(parseInvocation(['-h', 'restore'])).toMatchObject({ command: { kind: 'help' } });
  });

  it('reads --version as the version command', () => {
    expect(parseInvocation(['--version'])).toMatchObject({ command: { kind: 'version' } });
  });

  it('saves a backup here unless a folder is named', () => {
    expect(parseInvocation(['backup'])).toMatchObject({ command: { kind: 'backup', folder: '.' } });
    expect(parseInvocation(['backup', '~/Documents'])).toMatchObject({
      command: { kind: 'backup', folder: '~/Documents' },
    });
  });

  it('needs exactly one file to restore', () => {
    expect(parseInvocation(['restore', 'a.dump'])).toMatchObject({
      command: { kind: 'restore', file: 'a.dump' },
    });
    expect(parseInvocation(['restore'])).toMatchObject({
      ok: false,
      misuse: { kind: 'missing-file' },
    });
    expect(parseInvocation(['restore', 'a.dump', 'b.dump'])).toMatchObject({
      ok: false,
      misuse: { kind: 'extra-word', word: 'b.dump' },
    });
  });

  it('takes a word that starts with a dash after --', () => {
    expect(parseInvocation(['restore', '--', '-odd.dump'])).toMatchObject({
      command: { kind: 'restore', file: '-odd.dump' },
    });
  });

  it('reads options before or after the command', () => {
    fc.assert(
      fc.property(
        fc.subarray(KNOWN_OPTIONS),
        fc.subarray(KNOWN_OPTIONS),
        fc.constantFrom(...WORDLESS),
        (before, after, kind) => {
          const all = [...before, ...after];
          expect(parseInvocation([...before, kind, ...after])).toEqual({
            ok: true,
            command: { kind },
            options: {
              assumeYes: all.includes('-y') || all.includes('--yes'),
              noInput: all.includes('--no-input'),
              quiet: all.includes('-q') || all.includes('--quiet'),
            },
          });
        },
      ),
    );
  });

  it('never guesses an unknown option, wherever it stands', () => {
    fc.assert(
      fc.property(
        fc.constantFrom(...WORDLESS, 'backup', 'restore'),
        fc.stringMatching(/^--?[a-z]{3,8}$/).filter((option) => !KNOWN_OPTIONS.includes(option)),
        fc.boolean(),
        (kind, option, first) => {
          fc.pre(option !== '--help' && option !== '--version' && option !== '--yes');
          const args = first ? [option, kind, 'x'] : [kind, 'x', option];
          expect(parseInvocation(args)).toMatchObject({
            ok: false,
            misuse: { kind: 'unknown-option', word: option },
          });
        },
      ),
    );
  });

  it('refuses a command it does not know and an extra word after one it does', () => {
    fc.assert(
      fc.property(plainWord, fc.constantFrom(...WORDLESS), (word, kind) => {
        fc.pre(![...WORDLESS, 'backup', 'restore', 'help'].includes(word));
        expect(parseInvocation([word])).toMatchObject({
          ok: false,
          misuse: { kind: 'unknown-command', word },
        });
        expect(parseInvocation([kind, word])).toMatchObject({
          ok: false,
          misuse: { kind: 'extra-word', word },
        });
      }),
    );
  });

  it('does not mistake an inherited property name for a command', () => {
    expect(parseInvocation(['constructor'])).toMatchObject({
      ok: false,
      misuse: { kind: 'unknown-command', word: 'constructor' },
    });
  });
});
