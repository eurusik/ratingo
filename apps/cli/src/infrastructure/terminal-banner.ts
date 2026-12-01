import { type Standing } from '../application/ports';

import { type Look } from './terminal-look';
import { bold, BRAND_NAME, paint, type Role, roleOfTone, symbolsOf } from './terminal-style';

const WORDMARK = [
  '██████╗  █████╗ ████████╗██╗███╗   ██╗ ██████╗  ██████╗ ',
  '██╔══██╗██╔══██╗╚══██╔══╝██║████╗  ██║██╔════╝ ██╔═══██╗',
  '██████╔╝███████║   ██║   ██║██╔██╗ ██║██║  ███╗██║   ██║',
  '██╔══██╗██╔══██║   ██║   ██║██║╚██╗██║██║   ██║██║   ██║',
  '██║  ██║██║  ██║   ██║   ██║██║ ╚████║╚██████╔╝╚██████╔╝',
  '╚═╝  ╚═╝╚═╝  ╚═╝   ╚═╝   ╚═╝╚═╝  ╚═══╝ ╚═════╝  ╚═════╝ ',
] as const;
const SOLID = '█';
const WORDMARK_WIDTH = WORDMARK[0].length;
const INDENT = '  ';
const REVEAL_STEP = 4;
const COMMAND_NAME = `${BRAND_NAME} CLI`;
const COMMAND_SUFFIX = 'CLI';

export const plainTitle = (version: string | null): string =>
  version === null ? COMMAND_NAME : `${COMMAND_NAME} ${version}`;

const roleOf = (mark: string, isEdge: boolean): Role => {
  if (isEdge) return 'bright';
  return mark === SOLID ? 'accent' : 'accentDeep';
};

const wordmarkLine = (look: Look, line: string, revealed: number): string => {
  const isUnfinished = revealed < WORDMARK_WIDTH;
  const shown = [...line.slice(0, revealed)].map((mark, column) =>
    mark === ' ' ? mark : paint(look, roleOf(mark, isUnfinished && column >= revealed - 1), mark),
  );
  return `${INDENT}${shown.join('')}`;
};

const caption = (look: Look, version: string | null): string => {
  const shownVersion = version === null ? '' : ` ${paint(look, 'muted', version)}`;
  return `${INDENT}${bold(look, COMMAND_SUFFIX)}${shownVersion}`;
};

const frameAt = (look: Look, version: string | null, revealed: number): string[] => [
  ...WORDMARK.map((line) => wordmarkLine(look, line, revealed)),
  revealed >= WORDMARK_WIDTH ? caption(look, version) : '',
];

const SEPARATOR = '·';

export const standingLine = (look: Look, { tone, label, pointer }: Standing): string =>
  [
    `${INDENT}${paint(look, roleOfTone(tone), symbolsOf(look).badge)}`,
    bold(look, label),
    paint(look, 'muted', SEPARATOR),
    paint(look, 'accent', pointer),
  ].join(' ');

export const fitsWordmark = (look: Look, columns: number): boolean =>
  look.unicode && columns >= WORDMARK_WIDTH + INDENT.length;

export const bannerFrames = (look: Look, version: string | null, columns: number): string[][] => {
  if (!fitsWordmark(look, columns)) {
    return [[`${paint(look, 'accent', symbolsOf(look).brand)} ${bold(look, plainTitle(version))}`]];
  }
  const steps = Math.ceil(WORDMARK_WIDTH / REVEAL_STEP);
  return Array.from({ length: steps }, (_, step) =>
    frameAt(look, version, Math.min(WORDMARK_WIDTH, (step + 1) * REVEAL_STEP)),
  );
};
