import { type Card, type Tone } from '../application/ports';

import { type Look } from './terminal-look';
import { bold, BRAND_NAME, highlight, paint, type Role, symbolsOf } from './terminal-style';

interface Line {
  plain: string;
  shown: string;
}

const CARD_PADDING = 2;
const HEADER_GAP = 4;
const LABEL_GAP = 3;
const EMPTY_LINE: Line = { plain: '', shown: '' };

const TONE_ROLE: Readonly<Record<Tone, Role>> = {
  good: 'success',
  attention: 'warning',
  quiet: 'muted',
};

const headerOf = (look: Look, { badge }: Card, width: number): Line => {
  const symbols = symbolsOf(look);
  const brand = `${symbols.brand} ${BRAND_NAME}`;
  const state = `${symbols.badge} ${badge.text}`;
  const gap = ' '.repeat(Math.max(HEADER_GAP, width - brand.length - state.length));
  return {
    plain: `${brand}${gap}${state}`,
    shown: `${paint(look, 'accent', symbols.brand)} ${bold(look, BRAND_NAME)}${gap}${paint(look, TONE_ROLE[badge.tone], state)}`,
  };
};

const rowsOf = (look: Look, { rows }: Card): Line[] => {
  const labelWidth = Math.max(0, ...rows.map(([label]) => label.length));
  return rows.map(([label, value]) => {
    const gap = ' '.repeat(labelWidth - label.length + LABEL_GAP);
    return {
      plain: `${label}${gap}${value}`,
      shown: `${paint(look, 'muted', label)}${gap}${highlight(look, bold(look, value))}`,
    };
  });
};

const widthOf = (lines: readonly Line[]): number =>
  Math.max(0, ...lines.map(({ plain }) => plain.length));

export const cardLines = (look: Look, card: Card): string[] => {
  const symbols = symbolsOf(look);
  const [topLeft, topRight, bottomLeft, bottomRight] = symbols.corners;
  const rows = rowsOf(look, card);
  const inner = widthOf([headerOf(look, card, 0), ...rows]);
  const body = [headerOf(look, card, inner), EMPTY_LINE, ...rows];
  const edge = (left: string, right: string): string =>
    paint(look, 'muted', `${left}${symbols.line.repeat(inner + CARD_PADDING * 2)}${right}`);
  const side = paint(look, 'muted', symbols.side);
  const padding = ' '.repeat(CARD_PADDING);
  return [
    edge(topLeft, topRight),
    ...body.map(
      ({ plain, shown }) =>
        `${side}${padding}${shown}${' '.repeat(inner - plain.length)}${padding}${side}`,
    ),
    edge(bottomLeft, bottomRight),
  ];
};
