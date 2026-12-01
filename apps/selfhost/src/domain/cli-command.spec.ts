import * as fc from 'fast-check';

import { parseCliCommand } from './cli-command';

describe('parseCliCommand', () => {
  it.each([
    [['backup'], { kind: 'backup', printsOnlyPath: false }],
    [['backup', '--quiet'], { kind: 'backup', printsOnlyPath: true }],
    [['backups'], { kind: 'list-backups' }],
    [['restore', 'a.dump'], { kind: 'restore', backupName: 'a.dump' }],
    [[], { kind: 'help' }],
    [['--help'], { kind: 'help' }],
  ])('reads %j', (args, command) => {
    expect(parseCliCommand(args)).toEqual(command);
  });

  it.each([[['restore']], [['restore', 'a.dump', 'b.dump']], [['restore', '']]])(
    'asks for one backup name on %j',
    (args) => {
      expect(parseCliCommand(args)).toEqual({
        kind: 'help',
        problem: 'restore needs exactly one backup name',
      });
    },
  );

  it('explains any other input instead of acting on it', () => {
    const known = new Set(['backup', 'backups', 'restore', 'help', '--help', '-h']);
    fc.assert(
      fc.property(
        fc
          .array(fc.string(), { minLength: 1, maxLength: 4 })
          .filter(([first]) => !known.has(first)),
        (args) => {
          const command = parseCliCommand(args);
          expect(command.kind).toBe('help');
          expect(command).toHaveProperty('problem');
        },
      ),
    );
  });

  it('does not take extra words after backup or backups', () => {
    expect(parseCliCommand(['backup', 'now'])).toMatchObject({ kind: 'help' });
    expect(parseCliCommand(['backups', '--all'])).toMatchObject({ kind: 'help' });
  });
});
