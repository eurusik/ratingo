export type Command =
  | { kind: 'start' }
  | { kind: 'stop' }
  | { kind: 'update' }
  | { kind: 'backup'; folder: string }
  | { kind: 'restore'; file: string }
  | { kind: 'status' }
  | { kind: 'logs' }
  | { kind: 'version' }
  | { kind: 'uninstall' }
  | { kind: 'help' };

export interface Options {
  assumeYes: boolean;
  noInput: boolean;
  quiet: boolean;
}

export type Misuse =
  | { kind: 'unknown-command'; word: string }
  | { kind: 'unknown-option'; word: string }
  | { kind: 'extra-word'; word: string }
  | { kind: 'missing-file' };

type Parsed = { ok: true; command: Command } | { ok: false; misuse: Misuse };

export type Invocation = Parsed & { options: Options };

type WordlessKind = Exclude<Command['kind'], 'backup' | 'restore'>;
type Flag = keyof Options | 'help' | 'version';

const CURRENT_FOLDER = '.';
const END_OF_OPTIONS = '--';
const OPTION_PREFIX = '-';

const FLAGS: Readonly<Record<string, Flag>> = {
  '-y': 'assumeYes',
  '--yes': 'assumeYes',
  '--no-input': 'noInput',
  '-q': 'quiet',
  '--quiet': 'quiet',
  '-h': 'help',
  '--help': 'help',
  '--version': 'version',
};

const WORDLESS_COMMANDS: Readonly<Record<string, WordlessKind>> = {
  start: 'start',
  stop: 'stop',
  update: 'update',
  status: 'status',
  logs: 'logs',
  version: 'version',
  uninstall: 'uninstall',
  help: 'help',
};

interface Sorted {
  words: string[];
  flags: Set<Flag>;
  unknownOption?: string;
}

const lookUp = <T>(table: Readonly<Record<string, T>>, key: string): T | undefined =>
  Object.hasOwn(table, key) ? table[key] : undefined;

const looksLikeOption = (arg: string): boolean =>
  arg.startsWith(OPTION_PREFIX) && arg !== OPTION_PREFIX;

const sortArguments = (args: readonly string[]): Sorted => {
  const sorted: Sorted = { words: [], flags: new Set() };
  let onlyWords = false;
  for (const arg of args) {
    if (onlyWords || !looksLikeOption(arg)) {
      sorted.words.push(arg);
    } else if (arg === END_OF_OPTIONS) {
      onlyWords = true;
    } else {
      const flag = lookUp(FLAGS, arg);
      if (flag === undefined) sorted.unknownOption ??= arg;
      else sorted.flags.add(flag);
    }
  }
  return sorted;
};

const misuse = (problem: Misuse): Parsed => ({ ok: false, misuse: problem });
const command = (parsed: Command): Parsed => ({ ok: true, command: parsed });

const parseWords = ([name, ...rest]: readonly string[]): Parsed => {
  if (name === 'backup') {
    return rest.length > 1
      ? misuse({ kind: 'extra-word', word: rest[1] })
      : command({ kind: 'backup', folder: rest[0] ?? CURRENT_FOLDER });
  }
  if (name === 'restore') {
    if (rest.length === 0) return misuse({ kind: 'missing-file' });
    return rest.length > 1
      ? misuse({ kind: 'extra-word', word: rest[1] })
      : command({ kind: 'restore', file: rest[0] });
  }
  const kind = lookUp(WORDLESS_COMMANDS, name);
  if (kind === undefined) return misuse({ kind: 'unknown-command', word: name });
  return rest.length > 0 ? misuse({ kind: 'extra-word', word: rest[0] }) : command({ kind });
};

const parse = ({ words, flags, unknownOption }: Sorted): Parsed => {
  if (unknownOption !== undefined) return misuse({ kind: 'unknown-option', word: unknownOption });
  if (flags.has('help')) return command({ kind: 'help' });
  if (flags.has('version')) return command({ kind: 'version' });
  return words.length === 0 ? command({ kind: 'help' }) : parseWords(words);
};

export const parseInvocation = (args: readonly string[]): Invocation => {
  const sorted = sortArguments(args);
  return {
    ...parse(sorted),
    options: {
      assumeYes: sorted.flags.has('assumeYes'),
      noInput: sorted.flags.has('noInput'),
      quiet: sorted.flags.has('quiet'),
    },
  };
};
