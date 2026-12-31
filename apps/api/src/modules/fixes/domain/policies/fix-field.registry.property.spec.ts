import * as fc from 'fast-check';

import { FixField } from '../constants/fix.constants';

import { FIX_FIELDS, isSameFixValue, isTextField } from './fix-field.registry';

const fields = fc.constantFrom(...Object.values(FixField).filter(isTextField));
const messyText = fc
  .array(
    fc.oneof(
      fc.constantFrom(
        ' ',
        '\n',
        '\r',
        '\r\n',
        '\t',
        '\u00a0',
        '\u200b',
        '\u200d',
        '\u2028',
        '\u0308',
        '\ud800',
      ),
      fc.constantFrom('І', 'е', 'ї', 'a', '.', '🍴', '👩‍🚀', '🏽'),
      fc.string({ unit: 'binary' }),
    ),
    { maxLength: 40 },
  )
  .map((parts) => parts.join(''));

describe('fix text cleaning properties', () => {
  it('changes nothing when it runs again', () => {
    fc.assert(
      fc.property(fields, messyText, (field, raw) => {
        const once = FIX_FIELDS[field].clean(raw);
        expect(FIX_FIELDS[field].clean(once)).toBe(once);
      }),
    );
  });

  it('leaves no invisible characters or outer spaces', () => {
    fc.assert(
      fc.property(fields, messyText, (field, raw) => {
        const value = FIX_FIELDS[field].clean(raw);
        expect(value).toBe(value.trim());
        const apartFromEmoji = value.replace(/(\p{Extended_Pictographic}\P{L}?)\u200d/gu, '$1');
        expect(apartFromEmoji).not.toMatch(/(?!\n)[\p{Cc}\p{Cf}\p{Cs}]/u);
        expect(value).not.toMatch(/\n{3}/);
      }),
    );
  });

  it('treats a value and its cleaned form as the same', () => {
    fc.assert(
      fc.property(fields, messyText, (field, raw) => {
        expect(isSameFixValue(field, raw, FIX_FIELDS[field].clean(raw))).toBe(true);
      }),
    );
  });
});
