import { normalizeTitle, pickTitleMatch, type TitleCandidate } from './title-match.policy';

function candidate(overrides: Partial<TitleCandidate>): TitleCandidate {
  return { tmdbId: 1, title: null, originalTitle: null, year: null, ...overrides };
}

describe('normalizeTitle', () => {
  it('ignores case, punctuation, spacing and diacritics', () => {
    expect(normalizeTitle('The Hunger Games: Sunrise on the Reaping')).toBe(
      normalizeTitle('the hunger games — sunrise on the reaping'),
    );
    expect(normalizeTitle('Amélie')).toBe('amelie');
  });

  it('treats & as and', () => {
    expect(normalizeTitle('Fast & Furious')).toBe(normalizeTitle('Fast and Furious'));
  });

  it('keeps non-Latin letters', () => {
    expect(normalizeTitle('Тіні забутих предків')).toBe('тінізабутихпредків');
  });
});

describe('pickTitleMatch', () => {
  it('matches on the original title within one year', () => {
    const match = pickTitleMatch(
      [
        candidate({ tmdbId: 1, title: 'Tulsa King', year: 2019 }),
        candidate({ tmdbId: 2, title: 'Король Талси', originalTitle: 'Tulsa King', year: 2022 }),
      ],
      { title: 'Tulsa King', year: 2023 },
    );
    expect(match?.tmdbId).toBe(2);
  });

  it('prefers the candidate with the closest year', () => {
    const match = pickTitleMatch(
      [
        candidate({ tmdbId: 1, title: 'Dune', year: 2020 }),
        candidate({ tmdbId: 2, title: 'Dune', year: 2021 }),
      ],
      { title: 'Dune', year: 2021 },
    );
    expect(match?.tmdbId).toBe(2);
  });

  it('rejects a title match whose year is further than one year off', () => {
    expect(
      pickTitleMatch([candidate({ title: 'Dune', year: 1984 })], { title: 'Dune', year: 2021 }),
    ).toBeNull();
  });

  it('rejects a candidate with the right year but another title', () => {
    expect(
      pickTitleMatch([candidate({ title: 'Dune: Part Two', year: 2024 })], {
        title: 'Dune',
        year: 2024,
      }),
    ).toBeNull();
  });

  it('skips candidates without a release year', () => {
    expect(
      pickTitleMatch([candidate({ title: 'Dune', year: null })], { title: 'Dune', year: 2021 }),
    ).toBeNull();
  });

  it('returns null for a title with no letters or digits', () => {
    expect(
      pickTitleMatch([candidate({ title: '...', year: 2021 })], { title: '...', year: 2021 }),
    ).toBeNull();
  });
});
