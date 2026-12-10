import { crewCredit } from '../testing/title-credits-fixtures.testing';

import { groupCrew } from './crew-groups.utils';

describe('groupCrew', () => {
  it('builds one key row per person with key jobs in the fixed order, then producers', () => {
    const crew = [
      crewCredit({ tmdbId: 1, position: 0, job: 'Producer', department: 'Production' }),
      crewCredit({ tmdbId: 1, position: 1, job: 'Screenplay', department: 'Writing' }),
      crewCredit({ tmdbId: 1, position: 2, job: 'Director', department: 'Directing' }),
      crewCredit({ tmdbId: 2, position: 3, job: 'Original Music Composer', department: 'Sound' }),
      crewCredit({ tmdbId: 3, position: 4, job: 'Story', department: 'Writing' }),
      crewCredit({ tmdbId: 4, position: 5, job: 'Executive Producer', department: 'Production' }),
    ];

    const groups = groupCrew(crew);

    expect(
      groups.keyPeople.map((entry) => [entry.tmdbId, entry.jobs.map((job) => job.code)]),
    ).toEqual([
      [1, ['director', 'screenplay']],
      [3, ['story']],
      [2, ['original_music_composer']],
    ]);
    expect(
      groups.producers.map((entry) => [entry.tmdbId, entry.jobs.map((job) => job.code)]),
    ).toEqual([
      [1, ['producer']],
      [4, ['executive_producer']],
    ]);
    expect(groups.otherDepartments).toEqual([]);
  });

  it('ranks people with the same key job by episode count', () => {
    const crew = [
      crewCredit({ tmdbId: 1, position: 0, job: 'Director', episodeCount: 2 }),
      crewCredit({ tmdbId: 2, position: 1, job: 'Director', episodeCount: 9 }),
      crewCredit({ tmdbId: 3, position: 2, job: 'Creator', department: 'Writing' }),
    ];

    expect(groupCrew(crew).keyPeople.map((entry) => entry.tmdbId)).toEqual([3, 2, 1]);
  });

  it('groups everyone else by department in a fixed order, people by episodes', () => {
    const crew = [
      crewCredit({
        tmdbId: 1,
        position: 0,
        job: 'Boom Operator',
        department: 'Sound',
        episodeCount: 3,
      }),
      crewCredit({ tmdbId: 2, position: 1, job: 'Key Grip', department: 'Crew' }),
      crewCredit({
        tmdbId: 3,
        position: 2,
        job: 'Sound Mixer',
        department: 'Sound',
        episodeCount: 8,
      }),
      crewCredit({
        tmdbId: 1,
        position: 3,
        job: 'Sound Designer',
        department: 'Sound',
        episodeCount: 1,
      }),
      crewCredit({
        tmdbId: 4,
        position: 4,
        job: 'Teleplay',
        department: 'Writing',
        episodeCount: 1,
      }),
      crewCredit({ tmdbId: 5, position: 5, job: 'Gaffer', department: null }),
      crewCredit({ tmdbId: 6, position: 6, job: 'Puppeteer', department: 'Puppetry' }),
    ];

    const { otherDepartments } = groupCrew(crew);

    expect(otherDepartments.map((department) => department.department)).toEqual([
      'writing',
      'sound',
      'crew',
      'puppetry',
    ]);
    expect(otherDepartments[1].people.map((entry) => entry.tmdbId)).toEqual([3, 1]);
    expect(otherDepartments[1].people[1].jobs).toEqual([
      { code: 'boom_operator', episodeCount: 3 },
      { code: 'sound_designer', episodeCount: 1 },
    ]);
    expect(otherDepartments[2].people.map((entry) => entry.tmdbId)).toEqual([2, 5]);
  });
});
