import { CREDIT_GROUP } from '@/modules/people/domain/constants/credit-group';

import { MediaType } from '@/common/enums/media-type.enum';

import { toFollowedPersonDto, toPersonFollowDto, toUpcomingTitleDto } from './me-people.mapper';

describe('toPersonFollowDto', () => {
  const followedAt = new Date('2026-12-01T10:00:00.000Z');

  it('writes the follow date as an ISO string', () => {
    expect(
      toPersonFollowDto({ tmdbId: 6193, notifyGroups: [CREDIT_GROUP.ACTING], followedAt }),
    ).toEqual({
      tmdbId: 6193,
      followedAt: '2026-12-01T10:00:00.000Z',
      notifyGroups: ['acting'],
    });
  });

  it('keeps null roles for a follow with all roles', () => {
    expect(
      toPersonFollowDto({ tmdbId: 6193, notifyGroups: null, followedAt }).notifyGroups,
    ).toBeNull();
  });
});

describe('toFollowedPersonDto', () => {
  const person = {
    personId: 'p1',
    tmdbId: 6193,
    name: 'Ann Actor',
    profilePath: null,
    knownForDepartment: 'Directing',
    notifyGroups: null,
    followedAt: new Date('2026-12-01T10:00:00.000Z'),
    progress: { seen: 3, total: 40, inCatalog: 12 },
    mainGroup: CREDIT_GROUP.DIRECTING,
    mainGroupProgress: { seen: 7, total: 25, inCatalog: 10 },
    nextUpcoming: null,
  };

  it('carries the main group next to the all-credits progress', () => {
    expect(toFollowedPersonDto(person)).toMatchObject({
      progress: { seen: 3, total: 40, inCatalog: 12 },
      mainGroup: 'directing',
      mainGroupProgress: { seen: 7, total: 25, inCatalog: 10 },
    });
  });

  it('carries the catalog media of the next upcoming title, or none', () => {
    const nextUpcoming = {
      mediaType: MediaType.MOVIE,
      titleTmdbId: 603,
      title: 'The Matrix 5',
      posterPath: null,
      releaseDate: '2999-01-01',
      catalogMedia: { id: 'media-1', slug: 'the-matrix-5' },
      people: [],
    };

    expect(toFollowedPersonDto({ ...person, nextUpcoming }).nextUpcoming?.media).toEqual({
      id: 'media-1',
      slug: 'the-matrix-5',
    });
    expect(
      toFollowedPersonDto({ ...person, nextUpcoming: { ...nextUpcoming, catalogMedia: null } })
        .nextUpcoming?.media,
    ).toBeNull();
  });

  it('keeps both main group fields null for a person without credits', () => {
    const dto = toFollowedPersonDto({ ...person, mainGroup: null, mainGroupProgress: null });

    expect(dto.mainGroup).toBeNull();
    expect(dto.mainGroupProgress).toBeNull();
  });
});

describe('toUpcomingTitleDto', () => {
  const title = {
    mediaType: MediaType.MOVIE,
    titleTmdbId: 603,
    title: 'The Matrix 5',
    posterPath: null,
    releaseDate: '2999-01-01',
    catalogMedia: { id: 'media-1', slug: 'the-matrix-5' },
    people: [],
  };

  it('carries the catalog id and slug of a catalog title', () => {
    expect(toUpcomingTitleDto(title).media).toEqual({ id: 'media-1', slug: 'the-matrix-5' });
    expect(toUpcomingTitleDto(title)).not.toHaveProperty('slug');
  });

  it('has no media for a title outside the catalog', () => {
    expect(toUpcomingTitleDto({ ...title, catalogMedia: null }).media).toBeNull();
  });
});
