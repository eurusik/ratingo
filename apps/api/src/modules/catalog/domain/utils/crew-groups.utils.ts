import {
  DEPARTMENT_CODE_ORDER,
  KEY_CREW_JOB_CODES,
  PRODUCER_JOB_CODES,
  UNKNOWN_DEPARTMENT_CODE,
  UNKNOWN_JOB_CODE,
} from '../constants/credit-grouping.constants';
import {
  type CreditedPerson,
  type CrewDepartment,
  type CrewEntry,
  type CrewGroups,
  type TitleCrewCredit,
} from '../types/title-credits.types';

import { creditCodeOf } from './credit-code.utils';
import { maxKnown } from './known-number.utils';

interface CrewSlot {
  person: CreditedPerson;
  code: string;
  department: string;
  episodeCount: number | null;
  position: number;
}

interface CrewPersonJob {
  code: string;
  episodeCount: number | null;
  position: number;
}

interface CrewPerson {
  person: CreditedPerson;
  jobs: CrewPersonJob[];
  position: number;
}

const KEY_JOB_RANKS: ReadonlyMap<string, number> = rankMapOf(KEY_CREW_JOB_CODES);
const PRODUCER_JOB_RANKS: ReadonlyMap<string, number> = rankMapOf(PRODUCER_JOB_CODES);
const DEPARTMENT_RANKS: ReadonlyMap<string, number> = rankMapOf(DEPARTMENT_CODE_ORDER);

export function groupCrew(crew: readonly TitleCrewCredit[]): CrewGroups {
  const slots = crew.map(toSlot);
  const keySlots = slots.filter((slot) => KEY_JOB_RANKS.has(slot.code));
  const producerSlots = slots.filter((slot) => PRODUCER_JOB_RANKS.has(slot.code));
  const otherSlots = slots.filter(
    (slot) => !KEY_JOB_RANKS.has(slot.code) && !PRODUCER_JOB_RANKS.has(slot.code),
  );
  return {
    keyPeople: rankedEntries(keySlots, KEY_JOB_RANKS),
    producers: rankedEntries(producerSlots, PRODUCER_JOB_RANKS),
    otherDepartments: departmentsOf(otherSlots),
  };
}

function toSlot(credit: TitleCrewCredit): CrewSlot {
  return {
    person: {
      tmdbId: credit.tmdbId,
      name: credit.name,
      originalName: credit.originalName,
      profilePath: credit.profilePath,
      isStub: credit.isStub,
    },
    code: creditCodeOf(credit.job) || UNKNOWN_JOB_CODE,
    department: creditCodeOf(credit.department ?? '') || UNKNOWN_DEPARTMENT_CODE,
    episodeCount: credit.episodeCount,
    position: credit.position,
  };
}

function rankedEntries(
  slots: readonly CrewSlot[],
  ranks: ReadonlyMap<string, number>,
): CrewEntry[] {
  const rankOf = (job: CrewPersonJob): number => ranks.get(job.code) ?? ranks.size;
  return crewPeopleOf(slots)
    .map((person) => ({
      ...person,
      jobs: [...person.jobs].sort((a, b) => rankOf(a) - rankOf(b) || a.position - b.position),
    }))
    .sort(
      (a, b) =>
        rankOf(a.jobs[0]) - rankOf(b.jobs[0]) ||
        episodesOf(b.jobs[0]) - episodesOf(a.jobs[0]) ||
        a.position - b.position,
    )
    .map(toCrewEntry);
}

function departmentsOf(slots: readonly CrewSlot[]): CrewDepartment[] {
  const slotsByDepartment = new Map<string, CrewSlot[]>();
  for (const slot of slots) {
    const departmentSlots = slotsByDepartment.get(slot.department) ?? [];
    departmentSlots.push(slot);
    slotsByDepartment.set(slot.department, departmentSlots);
  }
  return [...slotsByDepartment.entries()]
    .sort(([a], [b]) => byDepartment(a, b))
    .map(([department, departmentSlots]) => ({
      department,
      people: crewPeopleOf(departmentSlots)
        .sort((a, b) => mostEpisodes(b) - mostEpisodes(a) || a.position - b.position)
        .map(toCrewEntry),
    }));
}

function crewPeopleOf(slots: readonly CrewSlot[]): CrewPerson[] {
  const byPerson = new Map<number, CrewPerson>();
  for (const slot of [...slots].sort((a, b) => a.position - b.position)) {
    const known = byPerson.get(slot.person.tmdbId);
    const job = { code: slot.code, episodeCount: slot.episodeCount, position: slot.position };
    if (known === undefined) {
      byPerson.set(slot.person.tmdbId, {
        person: slot.person,
        jobs: [job],
        position: slot.position,
      });
      continue;
    }
    byPerson.set(slot.person.tmdbId, { ...known, jobs: withJob(known.jobs, job) });
  }
  return [...byPerson.values()];
}

function withJob(jobs: readonly CrewPersonJob[], job: CrewPersonJob): CrewPersonJob[] {
  const same = jobs.find((known) => known.code === job.code);
  if (same === undefined) {
    return [...jobs, job];
  }
  return jobs.map((known) =>
    known === same
      ? { ...known, episodeCount: maxKnown(known.episodeCount, job.episodeCount) }
      : known,
  );
}

function byDepartment(a: string, b: string): number {
  const rankA = DEPARTMENT_RANKS.get(a) ?? DEPARTMENT_RANKS.size;
  const rankB = DEPARTMENT_RANKS.get(b) ?? DEPARTMENT_RANKS.size;
  return rankA - rankB || a.localeCompare(b);
}

function mostEpisodes(person: CrewPerson): number {
  return Math.max(...person.jobs.map(episodesOf));
}

function episodesOf(job: CrewPersonJob): number {
  return job.episodeCount ?? 0;
}

function rankMapOf(codes: readonly string[]): ReadonlyMap<string, number> {
  return new Map(codes.map((code, index) => [code, index]));
}

function toCrewEntry({ person, jobs }: CrewPerson): CrewEntry {
  return {
    ...person,
    jobs: jobs.map(({ code, episodeCount }) => ({ code, episodeCount })),
  };
}
