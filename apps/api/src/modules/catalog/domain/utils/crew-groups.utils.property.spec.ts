import * as fc from 'fast-check';

import { KEY_CREW_JOB_CODES, PRODUCER_JOB_CODES } from '../constants/credit-grouping.constants';
import { crewCreditsArb } from '../testing/title-credits-fixtures.testing';
import { type CrewEntry } from '../types/title-credits.types';

import { creditCodeOf } from './credit-code.utils';
import { groupCrew } from './crew-groups.utils';

const KEY_CODES: ReadonlySet<string> = new Set(KEY_CREW_JOB_CODES);
const PRODUCER_CODES: ReadonlySet<string> = new Set(PRODUCER_JOB_CODES);
const KEY_RANKS: ReadonlyMap<string, number> = new Map(
  KEY_CREW_JOB_CODES.map((code, rank) => [code, rank]),
);

function personJobPairs(entries: readonly CrewEntry[]): string[] {
  return entries.flatMap((entry) => entry.jobs.map((job) => `${entry.tmdbId}:${job.code}`));
}

function expectOneEntryPerPerson(entries: readonly CrewEntry[]): void {
  const ids = entries.map((entry) => entry.tmdbId);
  expect(new Set(ids).size).toBe(ids.length);
}

describe('crew grouping - properties', () => {
  it('lists each job of each person exactly once across the sections', () => {
    fc.assert(
      fc.property(crewCreditsArb, (crew) => {
        const groups = groupCrew(crew);
        const listed = [
          ...personJobPairs(groups.keyPeople),
          ...personJobPairs(groups.producers),
          ...groups.otherDepartments.flatMap((department) => personJobPairs(department.people)),
        ];
        const expected = new Set(
          crew.map((credit) => `${credit.tmdbId}:${creditCodeOf(credit.job)}`),
        );

        expect(listed).toHaveLength(new Set(listed).size);
        expect(new Set(listed)).toEqual(expected);
      }),
    );
  });

  it('keeps one entry per person in each section with jobs as stable codes in the fixed order', () => {
    fc.assert(
      fc.property(crewCreditsArb, (crew) => {
        const groups = groupCrew(crew);

        expectOneEntryPerPerson(groups.keyPeople);
        expectOneEntryPerPerson(groups.producers);
        groups.otherDepartments.forEach((department) => expectOneEntryPerPerson(department.people));
        for (const entry of groups.keyPeople) {
          const ranks = entry.jobs.map((job) => KEY_RANKS.get(job.code) ?? -1);
          expect(ranks.every((rank) => rank >= 0)).toBe(true);
          expect(ranks).toEqual([...ranks].sort((a, b) => a - b));
        }
        for (const entry of groups.producers) {
          expect(entry.jobs.every((job) => PRODUCER_CODES.has(job.code))).toBe(true);
        }
        for (const department of groups.otherDepartments) {
          expect(department.department).toMatch(/^[a-z0-9_]+$/);
          for (const entry of department.people) {
            for (const job of entry.jobs) {
              expect(job.code).toMatch(/^[a-z0-9_]+$/);
              expect(KEY_CODES.has(job.code) || PRODUCER_CODES.has(job.code)).toBe(false);
            }
          }
        }
      }),
    );
  });

  it('orders key people by their highest key job', () => {
    fc.assert(
      fc.property(crewCreditsArb, (crew) => {
        const bestRanks = groupCrew(crew).keyPeople.map(
          (entry) => KEY_RANKS.get(entry.jobs[0].code) ?? -1,
        );
        expect(bestRanks).toEqual([...bestRanks].sort((a, b) => a - b));
      }),
    );
  });
});
