import {
  findSearchMatch,
  toSearchableText,
  type SearchQuery,
  type SearchableText,
  type TextRange,
} from '@/shared/lib';
import type { CreditGroup } from './credit-groups';
import type { CreditRow } from './credit-rows';

export interface SearchableRow {
  row: CreditRow;
  name: SearchableText;
  originalName?: SearchableText;
  role?: SearchableText;
}

export interface RowMatch {
  row: CreditRow;
  name?: TextRange;
  role?: TextRange;
}

function rowsOf(group: CreditGroup): CreditRow[] {
  return group.kind === 'list' ? group.rows : group.sections.flatMap((section) => section.rows);
}

function searchable(text: string | undefined): SearchableText | undefined {
  return text === undefined ? undefined : toSearchableText(text);
}

export function toSearchableRows(groups: readonly CreditGroup[]): SearchableRow[] {
  return groups.flatMap(rowsOf).map((row) => ({
    row,
    name: toSearchableText(row.name),
    originalName: searchable(row.originalName),
    role: searchable(row.roleSearchText),
  }));
}

function matchOf(text: SearchableText | undefined, query: SearchQuery): TextRange | undefined {
  return (text && findSearchMatch(text, query)) ?? undefined;
}

function shownPart(range: TextRange | undefined, row: CreditRow): TextRange | undefined {
  return range && row.role && range.end <= row.role.role.length ? range : undefined;
}

export function searchRows(rows: readonly SearchableRow[], query: SearchQuery): RowMatch[] {
  const found = new Map<string, RowMatch>();
  for (const candidate of rows) {
    if (found.has(candidate.row.key)) continue;
    const name = matchOf(candidate.name, query);
    const role = matchOf(candidate.role, query);
    if (name || role || matchOf(candidate.originalName, query)) {
      found.set(candidate.row.key, {
        row: candidate.row,
        name,
        role: shownPart(role, candidate.row),
      });
    }
  }
  return [...found.values()];
}
