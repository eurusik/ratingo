import { utcDateFromDayId } from '@/common/utils/date.util';

import { firstShadowMismatch } from './person-shadow.policy';

describe('firstShadowMismatch', () => {
  it('finds nothing in equal structures', () => {
    const page = {
      groups: [{ group: 'acting', total: 2 }],
      at: utcDateFromDayId('20261201'),
      none: null,
    };

    expect(firstShadowMismatch(page, structuredClone(page))).toBeNull();
  });

  it('names the section and the path of the first difference', () => {
    expect(
      firstShadowMismatch(
        { profile: { name: 'A' }, credits: { items: [{ id: 1 }, { id: 2 }] } },
        { profile: { name: 'A' }, credits: { items: [{ id: 1 }, { id: 3 }] } },
      ),
    ).toEqual({ field: 'credits', path: 'credits.items[1].id' });
  });

  it('reports a missing item, a missing key and a null against a value', () => {
    expect(firstShadowMismatch({ a: [1, 2] }, { a: [1] })).toEqual({ field: 'a', path: 'a[1]' });
    expect(firstShadowMismatch({ a: { b: 1 } }, { a: {} })).toEqual({ field: 'a', path: 'a.b' });
    expect(firstShadowMismatch({ a: { b: null } }, { a: { b: {} } })).toEqual({
      field: 'a',
      path: 'a.b',
    });
  });

  it('compares dates by time', () => {
    expect(
      firstShadowMismatch(
        { at: utcDateFromDayId('20261201') },
        { at: utcDateFromDayId('20261201') },
      ),
    ).toBeNull();
    expect(
      firstShadowMismatch(
        { at: utcDateFromDayId('20261201') },
        { at: utcDateFromDayId('20261202') },
      ),
    ).toEqual({
      field: 'at',
      path: 'at',
    });
  });
});
