import fc from 'fast-check';
import type { CastPerson, CrewPerson, ShowCast, TitleCrew } from '@/shared/api';
import { getDictionary } from '@/shared/i18n';
import { toSearchQuery } from '@/shared/lib';
import { toCreditGroups, type FoldGroup, type ListGroup } from './credit-groups';
import { joinJobLabels, jobLabel, lowercaseFirst } from './credit-labels';
import { castRow, crewRow } from './credit-rows';
import { searchRows, toSearchableRows } from './credit-search';

const labels = { copy: getDictionary('uk').credits, locale: 'uk' } as const;

function castPerson(overrides: Partial<CastPerson>): CastPerson {
  return {
    tmdbId: 1,
    slug: 'person',
    name: 'Людина',
    originalName: null,
    profilePath: null,
    isStub: false,
    character: null,
    episodeCount: null,
    ...overrides,
  };
}

function crewPerson(overrides: Partial<CrewPerson>): CrewPerson {
  return {
    tmdbId: 1,
    slug: 'person',
    name: 'Людина',
    originalName: null,
    profilePath: null,
    isStub: false,
    jobs: [],
    ...overrides,
  };
}

const friends: ShowCast = {
  castCount: 4,
  crewCount: 0,
  mainByBilling: false,
  main: [
    castPerson({
      tmdbId: 1,
      name: 'Дженніфер Еністон',
      character: 'Rachel Green',
      episodeCount: 236,
    }),
  ],
  recurring: [
    castPerson({ tmdbId: 2, name: 'Джеймс Майкл Тайлер', character: 'Gunther', episodeCount: 148 }),
  ],
  guest: [
    castPerson({ tmdbId: 3, name: 'Брюс Вілліс', character: 'Paul Stevens', episodeCount: 3 }),
    castPerson({ tmdbId: 4, name: 'Бред Пітт', character: 'Will Colbert', episodeCount: 1 }),
  ],
};

describe('job labels', () => {
  it('names a known job with a gender-neutral activity noun', () => {
    expect(jobLabel('director', labels)).toBe('Режисура');
  });

  it('turns an unknown code into readable words', () => {
    expect(jobLabel('key_grip_trainee', labels)).toBe('Key grip trainee');
  });

  it('joins several jobs once each, lowercasing all but the first', () => {
    expect(joinJobLabels(['director', 'screenplay', 'writer', 'producer'], labels)).toBe(
      'Режисура, сценарій, продюсування',
    );
  });

  it('keeps an acronym at the start of a later label', () => {
    expect(lowercaseFirst('ADR', 'uk')).toBe('ADR');
    expect(lowercaseFirst('Звук', 'uk')).toBe('звук');
  });
});

describe('credit groups', () => {
  it('puts show guests in a fold that counts them', () => {
    const groups = toCreditGroups({ kind: 'showCast', data: friends }, labels);
    const fold = groups.at(-1) as FoldGroup;

    expect(groups.map((group) => group.id)).toEqual(['regular', 'recurring', 'guest']);
    expect(fold).toMatchObject({ title: 'Гостьові ролі', count: '2' });
  });

  it('shows episode counts only outside the main cast', () => {
    const [regular, recurring] = toCreditGroups(
      { kind: 'showCast', data: friends },
      labels,
    ) as ListGroup[];

    expect(regular.rows[0].episodeCount).toBeUndefined();
    expect(recurring.rows[0].episodeCount).toBe(148);
  });

  it('captions an anthology main cast by billing', () => {
    const [regular] = toCreditGroups(
      { kind: 'showCast', data: { ...friends, mainByBilling: true } },
      labels,
    ) as ListGroup[];

    expect(regular.caption).toBe('Перші в титрах');
  });

  it('leaves out empty groups', () => {
    const groups = toCreditGroups(
      { kind: 'showCast', data: { ...friends, recurring: [], guest: [] } },
      labels,
    );

    expect(groups.map((group) => group.id)).toEqual(['regular']);
  });

  it('counts each crew member once in the fold, even across departments', () => {
    const person = crewPerson({ tmdbId: 7, name: 'Звукорежисура' });
    const crew: TitleCrew = {
      castCount: 0,
      crewCount: 2,
      keyPeople: [],
      producers: [],
      otherDepartments: [
        {
          department: 'sound',
          people: [{ ...person, jobs: [{ code: 'sound', episodeCount: null }] }],
        },
        {
          department: 'visual_effects',
          people: [{ ...person, jobs: [{ code: 'vfx_artist', episodeCount: null }] }],
        },
      ],
    };
    const [fold] = toCreditGroups({ kind: 'crew', data: crew }, labels) as FoldGroup[];

    expect(fold).toMatchObject({ title: 'Уся знімальна група', count: '1' });
  });
});

describe('credit rows', () => {
  it('asks crawlers not to follow links to stub person pages', () => {
    expect(castRow(castPerson({ isStub: true }), { withEpisodes: false }).rel).toBe('nofollow');
    expect(crewRow(crewPerson({ isStub: true, jobs: [] }), labels).rel).toBe('nofollow');
    expect(castRow(castPerson({ isStub: false }), { withEpisodes: false }).rel).toBeUndefined();
  });

  it('shows the first role without notes and counts the others', () => {
    const row = castRow(castPerson({ character: 'Duke (voice) / Bellwether / Mayor' }), {
      withEpisodes: false,
    });

    expect(row.role).toEqual({ role: 'Duke', moreCount: 2 });
    expect(row.roleSearchText).toBe('Duke / Bellwether / Mayor');
  });
});

describe('credit search', () => {
  const rows = toSearchableRows(toCreditGroups({ kind: 'showCast', data: friends }, labels));

  it('finds a character inside a collapsed group from Ukrainian letters', () => {
    const query = toSearchQuery('пол');
    const [match] = searchRows(rows, query!);

    expect(match.row.name).toBe('Брюс Вілліс');
    expect(match.role).toEqual({ start: 0, end: 4 });
  });

  it('finds a later role but highlights only what the row shows', () => {
    const withRoles = toSearchableRows([
      {
        kind: 'list',
        id: 'lead',
        title: 'Головні ролі',
        rows: [castRow(castPerson({ character: 'Duke / Bellwether' }), { withEpisodes: false })],
      },
    ]);
    const [match] = searchRows(withRoles, toSearchQuery('bellwether')!);

    expect(match.row.role?.role).toBe('Duke');
    expect(match.role).toBeUndefined();
  });

  it('lists each person at most once', () => {
    fc.assert(
      fc.property(fc.constantFrom('а', 'e', 'r', 'ре', 'л', 'i'), (text) => {
        const keys = searchRows(rows, toSearchQuery(text)!).map((match) => match.row.key);
        expect(new Set(keys).size).toBe(keys.length);
      }),
    );
  });
});
