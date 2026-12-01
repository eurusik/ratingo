import * as fc from 'fast-check';

import { type Card } from '../application/ports';
import { anyDecoratedLook, BARE_LOOK, FULL_LOOK, shownWord } from '../test-support/looks';
import { withoutStyling } from '../test-support/styling';

import { cardLines } from './terminal-card';

const anyCard = fc.record<Card>({
  badge: fc.record({ text: shownWord, tone: fc.constantFrom('good', 'attention', 'quiet') }),
  rows: fc.array(fc.tuple(shownWord, shownWord), { maxLength: 4 }),
});

const RUNNING: Card = {
  badge: { text: 'running', tone: 'good' },
  rows: [
    ['Address', 'http://localhost:8080'],
    ['Version', '2.3.1'],
  ],
};

describe('cardLines', () => {
  it('draws a closed box: every line is the same width in every look', () => {
    fc.assert(
      fc.property(anyDecoratedLook, anyCard, (look, card) => {
        const widths = cardLines(look, card).map((line) => withoutStyling(line).length);
        expect(new Set(widths).size).toBe(1);
      }),
    );
  });

  it('shows the brand, the state and every row', () => {
    fc.assert(
      fc.property(anyDecoratedLook, anyCard, (look, card) => {
        const text = cardLines(look, card).map(withoutStyling).join('\n');
        expect(text).toContain('Ratingo');
        expect(text).toContain(card.badge.text);
        for (const [label, value] of card.rows) {
          expect(text).toContain(label);
          expect(text).toContain(value);
        }
      }),
    );
  });

  it('lines the values up under each other', () => {
    expect(cardLines(BARE_LOOK, RUNNING)).toEqual([
      '+-----------------------------------+',
      '|  > Ratingo             * running  |',
      '|                                   |',
      '|  Address   http://localhost:8080  |',
      '|  Version   2.3.1                  |',
      '+-----------------------------------+',
    ]);
  });

  it('uses rounded corners with Unicode and colors the state by its tone', () => {
    const [top, header] = cardLines(FULL_LOOK, RUNNING);

    expect(withoutStyling(top)[0]).toBe('╭');
    expect(header).toContain('\u001b[38;2;23;201;100m● running\u001b[0m');
  });
});
