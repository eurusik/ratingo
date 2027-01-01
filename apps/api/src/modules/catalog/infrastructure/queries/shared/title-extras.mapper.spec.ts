import { mapTitleExtras, type TitleExtrasRow } from './title-extras.mapper';

const EMPTY_ROW: TitleExtrasRow = {
  tagline: null,
  ageRating: null,
  usCertification: null,
  releaseDateYearOnly: null,
  mobileBackdropPath: null,
  hiddenStills: null,
  stillsCheckedAt: null,
};
const still = (index: number) => ({
  path: `/${index}.jpg`,
  width: 1920,
  height: 1080,
  episode: null,
});

describe('mapTitleExtras', () => {
  it('has nothing to show for a title nobody filled yet', () => {
    expect(mapTitleExtras(EMPTY_ROW, [])).toEqual({
      tagline: null,
      ageRating: null,
      usCertification: null,
      releaseDateYearOnly: false,
      mobileBackdrop: null,
      stills: null,
    });
  });

  it('carries the facts, the phone backdrop and the first stills', () => {
    const stills = Array.from({ length: 20 }, (_, index) => still(index));

    const extras = mapTitleExtras(
      {
        ...EMPTY_ROW,
        tagline: 'Твій розум це місце злочину',
        ageRating: '12+',
        usCertification: 'PG-13',
        releaseDateYearOnly: true,
        mobileBackdropPath: '/phone.jpg',
      },
      stills,
    );

    expect(extras).toMatchObject({
      tagline: 'Твій розум це місце злочину',
      ageRating: '12+',
      usCertification: 'PG-13',
      releaseDateYearOnly: true,
      stills: { total: 20, items: stills.slice(0, 12) },
    });
    expect(extras.mobileBackdrop?.original).toContain('/phone.jpg');
  });
});
