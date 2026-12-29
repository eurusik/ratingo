import * as fc from 'fast-check';

import { utcDateFromDayId } from '@/common/utils/date.util';

import { FixEntityKind, FixField } from '../constants/fix.constants';
import { OverrideState } from '../constants/override.constants';
import {
  indexCatalogTexts,
  toPlaceKey,
  type CatalogText,
  type CatalogTexts,
} from '../entities/catalog-text.entity';
import {
  isSameAddress,
  toAddressKey,
  type EpisodeAddress,
} from '../entities/episode-address.entity';
import type { SourceEpisode } from '../entities/episode-anchor.entity';
import type { EpisodeTextOverride, StoredOverride } from '../entities/stored-override.entity';

import { captureAnchor } from './episode-anchor.policy';
import { putBackOurTexts, takeOffOurTexts, type SettledWrite } from './source-write.policy';

const NOW = utcDateFromDayId('20261228');
const FIELD = FixField.EPISODE_OVERVIEW;

interface TrueEpisode {
  identity: string;
  isWatched: boolean;
  isUkrainian: boolean;
  version: number;
}

type Change =
  | { kind: 'insert'; at: number; isUkrainian: boolean }
  | { kind: 'remove'; at: number }
  | { kind: 'swap'; at: number }
  | { kind: 'rewrite'; at: number; isUkrainian: boolean };

interface Row extends SourceEpisode {
  text: string | null;
}

interface Site {
  rows: Row[];
  overrides: StoredOverride[];
}

const change: fc.Arbitrary<Change> = fc.oneof(
  fc.record({ kind: fc.constant('insert' as const), at: fc.nat(7), isUkrainian: fc.boolean() }),
  fc.record({ kind: fc.constant('remove' as const), at: fc.nat(7) }),
  fc.record({ kind: fc.constant('swap' as const), at: fc.nat(7) }),
  fc.record({ kind: fc.constant('rewrite' as const), at: fc.nat(7), isUkrainian: fc.boolean() }),
);

const season = fc.array(fc.record({ isWatched: fc.boolean(), isUkrainian: fc.boolean() }), {
  minLength: 2,
  maxLength: 7,
});

function textOf({ identity, isUkrainian, version }: TrueEpisode): string {
  return isUkrainian ? `Джерело ${identity} ${version}` : `Source ${identity} ${version}`;
}

function isUkrainianText(text: string | null): boolean {
  return text !== null && /[а-яіїєґ]/i.test(text);
}

function applyChange(before: TrueEpisode[], step: Change, stepNumber: number): TrueEpisode[] {
  const episodes = [...before];
  if (step.kind === 'insert') {
    const identity = `new${stepNumber}`;
    const { isUkrainian } = step;
    episodes.splice(step.at, 0, { identity, isWatched: false, isUkrainian, version: 0 });
  } else if (step.kind === 'remove') {
    episodes.splice(step.at, 1);
  } else if (step.at + 1 < episodes.length && step.kind === 'swap') {
    [episodes[step.at], episodes[step.at + 1]] = [episodes[step.at + 1], episodes[step.at]];
  } else if (step.at < episodes.length && step.kind === 'rewrite') {
    const { isUkrainian } = step;
    const version = stepNumber + 1;
    episodes[step.at] = { ...episodes[step.at], isUkrainian, version };
  }
  return episodes;
}

function toSourceEpisodes(episodes: TrueEpisode[]): SourceEpisode[] {
  return episodes.map(({ identity }, index) => ({
    seasonNumber: 1,
    episodeNumber: index + 1,
    originalTitle: `Title ${identity}`,
    airDay: `2026-01-${10 + index}`,
  }));
}

function toTexts(rows: Row[]): CatalogTexts {
  return indexCatalogTexts(
    rows.map(({ seasonNumber, episodeNumber, text }) => ({
      field: FIELD,
      address: { seasonNumber, episodeNumber },
      text,
    })),
  );
}

function writeTexts(rows: Row[], written: CatalogText[]): Row[] {
  const texts = indexCatalogTexts(written);
  return rows.map((row) => {
    const change = texts.get(toPlaceKey({ field: FIELD, address: row }));
    return change ? { ...row, text: change.text } : row;
  });
}

function writeAsSync(rows: Row[], episodes: TrueEpisode[], watched: ReadonlySet<string>): Row[] {
  const sent = toSourceEpisodes(episodes).map((episode, index): Row => {
    const incoming = textOf(episodes[index]);
    const stored = rows.find((row) => isSameAddress(row, episode))?.text ?? null;
    const keepsStored = isUkrainianText(stored) && !isUkrainianText(incoming);
    return { ...episode, text: keepsStored ? stored : incoming };
  });
  const ghosts = rows.filter(
    (row) => watched.has(toAddressKey(row)) && !sent.some((episode) => isSameAddress(episode, row)),
  );
  return [...sent, ...ghosts];
}

function sync(
  site: Site,
  episodes: TrueEpisode[],
  watched: ReadonlySet<string>,
): { site: Site; settled: SettledWrite } {
  const takenOff = takeOffOurTexts(site.overrides, toTexts(site.rows));
  const cleaned = writeTexts(site.rows, takenOff.written);
  const rows = writeAsSync(cleaned, episodes, watched);
  const settled = putBackOurTexts({
    overrides: takenOff.overrides,
    before: takenOff.texts,
    after: toTexts(rows),
    listing: { episodes: toSourceEpisodes(episodes), previousEpisodes: site.rows },
    now: NOW,
  });
  const byId = new Map(settled.overrides.map((override) => [override.id, override]));
  return {
    settled,
    site: {
      rows: writeTexts(rows, settled.written),
      overrides: takenOff.overrides
        .map((override) => byId.get(override.id) ?? override)
        .filter(({ state }) => state !== OverrideState.ARCHIVED),
    },
  };
}

function publishAll(episodes: TrueEpisode[]): Site {
  const listed = toSourceEpisodes(episodes);
  const overrides = episodes.map(({ identity }, index): EpisodeTextOverride => ({
    id: identity,
    mediaItemId: 'media',
    entityKind: FixEntityKind.EPISODE,
    field: FIELD,
    address: { seasonNumber: 1, episodeNumber: index + 1 },
    anchor: captureAnchor(listed[index], listed),
    state: OverrideState.ACTIVE,
    value: `Наше ${identity}`,
    sourceValue: textOf(episodes[index]),
    sourceChangedAt: null,
    detachedAt: null,
    detachedReason: null,
    headSeq: 1,
  }));
  return {
    overrides,
    rows: listed.map((row, index) => ({ ...row, text: overrides[index].value })),
  };
}

function expectOursOnlyAtHome({ rows, overrides }: Site, episodes: TrueEpisode[]): void {
  const home = (address: EpisodeAddress | null): string | null | undefined =>
    address && episodes[address.episodeNumber - 1]?.identity;
  const shown = new Map<string, string | null>();
  for (const { id, state, address, value, sourceValue } of overrides) {
    if (state !== OverrideState.ACTIVE || address === null) continue;
    expect(home(address)).toBe(id);
    expect(sourceValue).toMatch(new RegExp(`^(Джерело|Source) ${id} `));
    shown.set(toAddressKey(address), value);
  }
  for (const row of rows) {
    const ours = shown.get(toAddressKey(row));
    if (ours === undefined) expect(row.text ?? '').not.toMatch(/^Наше/);
    else expect(row.text).toBe(ours);
  }
}

function expectNoLeftovers({ rows }: Site, episodes: TrueEpisode[]): void {
  for (const { text, episodeNumber } of rows) {
    const [, textOwner] = / (e\d+) /.exec(text ?? '') ?? [];
    if (textOwner) expect(textOwner).toBe(episodes[episodeNumber - 1]?.identity);
  }
}

describe('source write properties', () => {
  it('shows our text only on its own episode and never loses it', () => {
    fc.assert(
      fc.property(
        season,
        fc.boolean(),
        fc.array(change, { minLength: 1, maxLength: 5 }),
        (start, hasGhosts, steps) => {
          let episodes = start.map((episode, index) => ({
            ...episode,
            identity: `e${index}`,
            version: 0,
          }));
          const watched = new Set(
            start.flatMap(({ isWatched }, index) =>
              hasGhosts && isWatched ? [`1:${index + 1}`] : [],
            ),
          );
          let site = publishAll(episodes);
          const values = site.overrides.map(({ value }) => value);

          steps.forEach((step, stepNumber) => {
            episodes = applyChange(episodes, step, stepNumber);
            ({ site } = sync(site, episodes, watched));

            expectOursOnlyAtHome(site, episodes);
            if (watched.size === 0) expectNoLeftovers(site, episodes);
            expect(site.overrides.map(({ value }) => value)).toEqual(values);
            const alive = new Set(episodes.map(({ identity }) => identity));
            for (const { id, state } of site.overrides) {
              expect(state).toBe(alive.has(id) ? OverrideState.ACTIVE : OverrideState.DETACHED);
            }
          });
        },
      ),
      { numRuns: 1000 },
    );
  });

  it('changes nothing when the source sends the same again', () => {
    fc.assert(
      fc.property(season, change, (start, step) => {
        const before = start.map((episode, index) => ({
          ...episode,
          identity: `e${index}`,
          version: 0,
        }));
        const after = applyChange(before, step, 0);
        const first = sync(publishAll(before), after, new Set());
        const second = sync(first.site, after, new Set());

        expect(second.settled.revisions).toEqual([]);
        expect(second.settled.sourceChangedIds).toEqual([]);
        expect(second.settled.hasFreedPlaces).toBe(false);
        expect(second.site.overrides).toEqual(first.site.overrides);
      }),
      { numRuns: 500 },
    );
  });
});
