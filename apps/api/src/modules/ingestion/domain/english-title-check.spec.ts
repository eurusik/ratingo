import fc from 'fast-check';

import { addUtcDays, utcDateFromDayId } from '@/common/utils/date.util';

import { ENGLISH_TITLE_RECHECK_DAYS } from './constants/english-title.constants';
import { isEnglishTitleCheckFresh } from './english-title-check';

const NOW = utcDateFromDayId('20261220');
const NOW_MS = NOW.getTime();

describe('isEnglishTitleCheckFresh', () => {
  it('is never fresh without a check', () => {
    fc.assert(
      fc.property(fc.option(fc.string()), (original) => {
        expect(
          isEnglishTitleCheckFresh({ originalTitle: original, checkedAt: null }, original, NOW_MS),
        ).toBe(false);
      }),
    );
  });

  it('is fresh only inside the recheck period for the same original', () => {
    fc.assert(
      fc.property(
        fc.integer({ min: -ENGLISH_TITLE_RECHECK_DAYS, max: 2 * ENGLISH_TITLE_RECHECK_DAYS }),
        fc.string(),
        (ageDays, original) => {
          const check = { originalTitle: original, checkedAt: addUtcDays(NOW, -ageDays) };
          expect(isEnglishTitleCheckFresh(check, original, NOW_MS)).toBe(
            ageDays >= 0 && ageDays < ENGLISH_TITLE_RECHECK_DAYS,
          );
        },
      ),
    );
  });

  it('goes stale as soon as the original changes', () => {
    fc.assert(
      fc.property(fc.string(), fc.string(), (checked, current) => {
        fc.pre(checked !== current);
        const check = { originalTitle: checked, checkedAt: NOW };
        expect(isEnglishTitleCheckFresh(check, current, NOW_MS)).toBe(false);
      }),
    );
  });

  it('treats a missing current original like a stored null', () => {
    expect(
      isEnglishTitleCheckFresh({ originalTitle: null, checkedAt: NOW }, undefined, NOW_MS),
    ).toBe(true);
  });
});
