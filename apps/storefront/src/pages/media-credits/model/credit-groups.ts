import { pluralize } from '@ratingo/web-core/lib';
import type { MovieCast, ShowCast, TitleCrew } from '@/shared/api';
import { interpolate } from '@/shared/i18n';
import { formatCompactCount } from '@/shared/lib';
import { departmentLabel, lowercaseFirst, type CreditLabels } from './credit-labels';
import { castRow, crewRow, type CreditRow } from './credit-rows';

export type TitleCredits =
  | { kind: 'movieCast'; data: MovieCast }
  | { kind: 'showCast'; data: ShowCast }
  | { kind: 'crew'; data: TitleCrew };

export interface CreditSection {
  id: string;
  title?: string;
  rows: CreditRow[];
}

export interface ListGroup {
  kind: 'list';
  id: string;
  title: string;
  caption?: string;
  rows: CreditRow[];
}

export interface FoldGroup {
  kind: 'fold';
  id: string;
  label: string;
  sections: CreditSection[];
}

export type CreditGroup = ListGroup | FoldGroup;

const FOLD_PREVIEW_NAMES = 3;
const FOLD_PREVIEW_DEPARTMENTS = 4;

function previewOf(names: string[], shown: number, { copy }: CreditLabels): string {
  const joined = names.slice(0, shown).join(', ');
  return names.length > shown ? interpolate(copy.foldMore, { names: joined }) : joined;
}

interface FoldContent {
  id: string;
  title: string;
  sections: CreditSection[];
  preview: string;
}

function foldGroup({ id, title, sections, preview }: FoldContent, labels: CreditLabels): FoldGroup {
  const count = new Set(sections.flatMap((section) => section.rows.map((row) => row.key))).size;
  return {
    kind: 'fold',
    id,
    label: interpolate(labels.copy.fold, {
      title,
      count: formatCompactCount(labels.locale, count),
      preview,
    }),
    sections,
  };
}

function movieCastGroups({ main, other }: MovieCast, { copy }: CreditLabels): CreditGroup[] {
  const plain = { withEpisodes: false };
  return [
    {
      kind: 'list',
      id: 'lead',
      title: copy.groups.lead,
      rows: main.map((person) => castRow(person, plain)),
    },
    {
      kind: 'list',
      id: 'other',
      title: copy.groups.other,
      rows: other.map((person) => castRow(person, plain)),
    },
  ];
}

function showCastGroups(cast: ShowCast, labels: CreditLabels): CreditGroup[] {
  const { copy } = labels;
  const counted = { withEpisodes: true };
  const guests = cast.guest.map((person) => castRow(person, counted));
  return [
    {
      kind: 'list',
      id: 'regular',
      title: copy.groups.regular,
      caption: cast.mainByBilling ? copy.captions.billing : copy.captions.mostEpisodes,
      rows: cast.main.map((person) => castRow(person, { withEpisodes: false })),
    },
    {
      kind: 'list',
      id: 'recurring',
      title: copy.groups.recurring,
      caption: copy.captions.recurring,
      rows: cast.recurring.map((person) => castRow(person, counted)),
    },
    foldGroup(
      {
        id: 'guest',
        title: copy.groups.guest,
        sections: [{ id: 'guest', rows: guests }],
        preview: previewOf(
          guests.map((row) => row.name),
          FOLD_PREVIEW_NAMES,
          labels,
        ),
      },
      labels,
    ),
  ];
}

function crewGroups(crew: TitleCrew, labels: CreditLabels): CreditGroup[] {
  const { copy, locale } = labels;
  const departments = crew.otherDepartments.map(({ department, people }) => ({
    id: department,
    title: departmentLabel(department, labels),
    rows: people.map((person) => crewRow(person, labels)),
  }));
  return [
    {
      kind: 'list',
      id: 'keyPeople',
      title: copy.groups.keyPeople,
      rows: crew.keyPeople.map((person) => crewRow(person, labels)),
    },
    {
      kind: 'list',
      id: 'producers',
      title: copy.groups.producers,
      rows: crew.producers.map((person) => crewRow(person, labels)),
    },
    foldGroup(
      {
        id: 'otherCrew',
        title: copy.groups.otherCrew,
        sections: departments,
        preview: previewOf(
          departments.map((department) => lowercaseFirst(department.title, locale)),
          FOLD_PREVIEW_DEPARTMENTS,
          labels,
        ),
      },
      labels,
    ),
  ];
}

function hasRows(group: CreditGroup): boolean {
  return group.kind === 'list'
    ? group.rows.length > 0
    : group.sections.some((section) => section.rows.length > 0);
}

export function toCreditGroups(credits: TitleCredits, labels: CreditLabels): CreditGroup[] {
  const groups =
    credits.kind === 'movieCast'
      ? movieCastGroups(credits.data, labels)
      : credits.kind === 'showCast'
        ? showCastGroups(credits.data, labels)
        : crewGroups(credits.data, labels);
  return groups.filter(hasRows);
}

export function episodesLabel(count: number, { copy, locale }: CreditLabels): string {
  return interpolate(pluralize(count, copy.episodes, locale), { count });
}
