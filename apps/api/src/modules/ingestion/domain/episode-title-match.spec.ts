import fc from 'fast-check';

import {
  isPlaceholderTitle,
  namesOfTitle,
  normalizedTitle,
  segmentTitles,
  titleKeyOf,
  titleSimilarity,
} from './episode-title-match';

describe('episode title match', () => {
  it.each(['Episode 12', 'Episódio 3', 'Серия 01', 'Серія 7', 'Chapter 1', '第5話', '', null])(
    'treats %p as a numbered placeholder',
    (title) => {
      expect(isPlaceholderTitle(title)).toBe(true);
      expect(titleKeyOf(title)).toBeNull();
    },
  );

  it.each(['Pilot', 'Вибір наосліп 2', 'Muscular Beaver 3'])(
    'keeps %p as a real title',
    (title) => {
      expect(isPlaceholderTitle(title)).toBe(false);
    },
  );

  it('ignores punctuation, articles, part markers and ampersands', () => {
    expect(normalizedTitle('The Storm, Part 2')).toBe(normalizedTitle('Storm (2)'));
    expect(normalizedTitle('Динозавр. 2 часть')).toBe(normalizedTitle('Динозавр. Часть 1'));
    expect(normalizedTitle('Dagski & Norb')).toBe(normalizedTitle('Dagski and Norb'));
    expect(normalizedTitle('H²-Whoa!')).toBe(normalizedTitle('H-2 Whoa'));
  });

  it.each([
    ['The Storm, Part 2', 'Storm (2)'],
    ['Storm: Part Two', 'Storm, pt. II'],
    ['Шторм. 1 часть', 'Шторм (1)'],
    ['Sturm, Teil I', 'Sturm (1)'],
    ['Storm, Part 01', 'Storm (1)'],
  ])('names %p and %p the same part of a story', (one, other) => {
    expect(namesOfTitle(one)).toEqual(namesOfTitle(other));
    expect(namesOfTitle(one)).toHaveLength(2);
  });

  it('names other parts of a story differently and a whole one only once', () => {
    expect(namesOfTitle('Storm (1)')).not.toEqual(namesOfTitle('Storm (2)'));
    expect(namesOfTitle('The Storm')).toEqual(['storm']);
    expect(namesOfTitle('Episode 5')).toEqual([]);
    expect(namesOfTitle(null)).toEqual([]);
  });

  it('splits only complete " / " segments', () => {
    expect(segmentTitles("Downtown as Fruits / Eugene's Bike")).toEqual([
      'Downtown as Fruits',
      "Eugene's Bike",
    ]);
    expect(segmentTitles('AC/DC')).toEqual([]);
    expect(segmentTitles('Alone / ')).toEqual([]);
  });

  it('scores similarity symmetrically within [0, 1] and 1 for itself', () => {
    const title = fc.string({ minLength: 2, maxLength: 30 });
    fc.assert(
      fc.property(title, title, (a, b) => {
        const left = titleKeyOf(a);
        const right = titleKeyOf(b);
        fc.pre(left !== null && right !== null);
        const similarity = titleSimilarity(left!, right!);
        return (
          similarity >= 0 &&
          similarity <= 1 &&
          similarity === titleSimilarity(right!, left!) &&
          titleSimilarity(left!, left!) === 1
        );
      }),
    );
  });
});
