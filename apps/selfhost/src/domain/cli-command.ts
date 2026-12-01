export type CliCommand =
  | { kind: 'backup' }
  | { kind: 'list-backups' }
  | { kind: 'restore'; backupName: string }
  | { kind: 'help'; problem?: string };

export const CLI_USAGE = [
  'Usage: ratingo <command>',
  '',
  '  backup            save the database now',
  '  backups           list the saved backups',
  '  restore <name>    bring back a backup on the next restart',
].join('\n');

const HELP_WORDS = new Set(['help', '--help', '-h']);

export const parseCliCommand = (args: readonly string[]): CliCommand => {
  const [command, ...rest] = args;
  if (command === undefined || HELP_WORDS.has(command)) return { kind: 'help' };
  if (command === 'backup' && rest.length === 0) return { kind: 'backup' };
  if (command === 'backups' && rest.length === 0) return { kind: 'list-backups' };
  if (command === 'restore') {
    return rest.length === 1 && rest[0] !== ''
      ? { kind: 'restore', backupName: rest[0] }
      : { kind: 'help', problem: 'restore needs exactly one backup name' };
  }
  return { kind: 'help', problem: `unknown command: ${args.join(' ')}` };
};
