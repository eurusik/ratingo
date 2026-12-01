import { type Tone } from '../application/ports';

import { type Look } from './terminal-look';

export type Mark = 'done' | 'step' | 'problem';

export type Role = 'accent' | 'accentDeep' | 'bright' | 'success' | 'warning' | 'danger' | 'muted';

export interface Symbols {
  done: string;
  step: string;
  problem: string;
  brand: string;
  badge: string;
  spinner: readonly string[];
  corners: readonly [topLeft: string, topRight: string, bottomLeft: string, bottomRight: string];
  side: string;
  line: string;
}

const ESCAPE = '\u001b[';
const RESET = `${ESCAPE}0m`;
const BOLD = '1';
const FULL_COLOR_PREFIX = '38;2;';

const PALETTE: Readonly<Record<Role, { full: string; basic: string }>> = {
  accent: { full: '4;133;247', basic: '34' },
  accentDeep: { full: '3;90;170', basic: '34' },
  bright: { full: '255;255;255', basic: '97' },
  success: { full: '23;201;100', basic: '32' },
  warning: { full: '247;183;80', basic: '33' },
  danger: { full: '219;59;62', basic: '31' },
  muted: { full: '159;159;169', basic: '2' },
};

const MARK_ROLE: Readonly<Record<Mark, Role>> = {
  done: 'success',
  step: 'muted',
  problem: 'danger',
};

const UNICODE_SYMBOLS: Symbols = {
  done: '✔',
  step: '●',
  problem: '✖',
  brand: '▶',
  badge: '●',
  spinner: ['⠋', '⠙', '⠹', '⠸', '⠼', '⠴', '⠦', '⠧', '⠇', '⠏'],
  corners: ['╭', '╮', '╰', '╯'],
  side: '│',
  line: '─',
};

const ASCII_SYMBOLS: Symbols = {
  done: '+',
  step: '*',
  problem: 'x',
  brand: '>',
  badge: '*',
  spinner: ['-', '\\', '|', '/'],
  corners: ['+', '+', '+', '+'],
  side: '|',
  line: '-',
};

const LINK = /https?:\/\/[^\s]+/g;
const COMMAND = /\bratingo [a-z][a-z-]*/g;
const HELP_ENTRY = /^( {2})(ratingo \S+(?: [<[][^\s]+)?|-[a-zA-Z](?:, --[a-z-]+)?|--[a-z-]+)/;
const HELP_HEADING = /^\S.*:$/;

const TONE_ROLE: Readonly<Record<Tone, Role>> = {
  good: 'success',
  attention: 'warning',
  quiet: 'muted',
};

export const roleOfTone = (tone: Tone): Role => TONE_ROLE[tone];

export const BRAND_NAME = 'Ratingo';
export const CLEAR_LINE = `\r${ESCAPE}2K`;
export const HIDE_CURSOR = `${ESCAPE}?25l`;
export const SHOW_CURSOR = `${ESCAPE}?25h`;
export const cursorUp = (lines: number): string => `${ESCAPE}${lines}A`;

export const symbolsOf = (look: Look): Symbols => (look.unicode ? UNICODE_SYMBOLS : ASCII_SYMBOLS);

const wrap = (look: Look, code: string, text: string): string =>
  look.colors === 'none' ? text : `${ESCAPE}${code}m${text}${RESET}`;

export const paint = (look: Look, role: Role, text: string): string =>
  wrap(
    look,
    look.colors === 'full' ? `${FULL_COLOR_PREFIX}${PALETTE[role].full}` : PALETTE[role].basic,
    text,
  );

export const bold = (look: Look, text: string): string => wrap(look, BOLD, text);

export const highlight = (look: Look, text: string): string =>
  text
    .replace(LINK, (link) => paint(look, 'accent', link))
    .replace(COMMAND, (command) => paint(look, 'accent', command));

export const marked = (look: Look, mark: Mark, line: string): string =>
  `${paint(look, MARK_ROLE[mark], symbolsOf(look)[mark])} ${highlight(look, line)}`;

export const spinning = (look: Look, frame: string, label: string): string =>
  `${paint(look, 'accent', frame)} ${label}`;

export const styledHelp = (look: Look, help: string): string =>
  help
    .split('\n')
    .map((line) => {
      if (HELP_HEADING.test(line)) return bold(look, line);
      const entry = HELP_ENTRY.exec(line);
      if (!entry) return highlight(look, line);
      const [whole, indent, name] = entry;
      return `${indent}${paint(look, 'accent', name)}${paint(look, 'muted', line.slice(whole.length))}`;
    })
    .join('\n');
