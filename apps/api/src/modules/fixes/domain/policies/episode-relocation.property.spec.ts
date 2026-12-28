import * as fc from 'fast-check';

import { FixField } from '../constants/fix.constants';
import { OverrideState } from '../constants/override.constants';
import type { EpisodeOverride, OpenEpisodeFix } from '../entities/anchored-row.entity';
import type { SourceEpisode } from '../entities/episode-anchor.entity';
import { isSameAddress, toAddressKey } from '../entities/episode-address.entity';

import { captureAnchor } from './episode-anchor.policy';
import { OpenFixMove, planOpenFixRelocation } from './open-fix-relocation.policy';
import { OverrideMove, planOverrideRelocation } from './override-relocation.policy';

interface TrueEpisode {
  identity: string;
  title: string | null;
  airDay: string;
}

type Show = TrueEpisode[][];

type Change =
  | { kind: 'insert'; season: number; at: number; hasTitle: boolean }
  | { kind: 'remove'; season: number; at: number }
  | { kind: 'swap'; season: number; at: number }
  | { kind: 'move'; season: number; at: number; to: number }
  | { kind: 'merge' };

interface ListedEpisode extends SourceEpisode {
  identity: string;
}

const anyChange: fc.Arbitrary<Change> = fc.oneof(
  fc.record({
    kind: fc.constant('insert' as const),
    season: fc.nat(1),
    at: fc.nat(8),
    hasTitle: fc.boolean(),
  }),
  fc.record({ kind: fc.constant('remove' as const), season: fc.nat(1), at: fc.nat(8) }),
  fc.record({ kind: fc.constant('swap' as const), season: fc.nat(1), at: fc.nat(8) }),
  fc.record({
    kind: fc.constant('move' as const),
    season: fc.nat(1),
    at: fc.nat(8),
    to: fc.nat(1),
  }),
  fc.record({ kind: fc.constant('merge' as const) }),
);

const titledChange = anyChange.map((step): Change =>
  step.kind === 'insert' ? { ...step, hasTitle: true } : step,
);

const reordering = anyChange.filter(({ kind }) => kind === 'swap' || kind === 'merge');

const show = fc
  .tuple(fc.integer({ min: 2, max: 6 }), fc.integer({ min: 1, max: 5 }))
  .map((sizes): Show =>
    sizes.map((size, season) =>
      Array.from({ length: size }, (_, index) => ({
        identity: `s${season}e${index}`,
        title: `Title s${season}e${index}`,
        airDay: `2026-0${season + 1}-${10 + index}`,
      })),
    ),
  );

function applyChange(before: Show, step: Change, stepNumber: number): Show {
  const seasons = before.map((episodes) => [...episodes]);
  if (step.kind === 'merge') return [seasons.flat(), []];
  const episodes = seasons[step.season];
  if (step.kind === 'insert') {
    const identity = `new${stepNumber}`;
    episodes.splice(step.at, 0, {
      identity,
      title: step.hasTitle ? `Title ${identity}` : 'TBA',
      airDay: `2026-12-${10 + stepNumber}`,
    });
  } else if (step.kind === 'remove') {
    episodes.splice(step.at, 1);
  } else if (step.kind === 'move') {
    seasons[step.to].push(...episodes.splice(step.at, 1));
  } else if (step.at + 1 < episodes.length) {
    [episodes[step.at], episodes[step.at + 1]] = [episodes[step.at + 1], episodes[step.at]];
  }
  return seasons;
}

function listShow(seasons: Show, daysStayOnNumbers: boolean): ListedEpisode[] {
  return seasons.flatMap((episodes, season) =>
    episodes.map(({ identity, title, airDay }, index) => ({
      identity,
      seasonNumber: season + 1,
      episodeNumber: index + 1,
      originalTitle: title,
      airDay: daysStayOnNumbers ? `2025-0${season + 1}-${10 + index}` : airDay,
    })),
  );
}

function placeOverrides(episodes: ListedEpisode[]): EpisodeOverride[] {
  return episodes.map((episode) => ({
    id: episode.identity,
    field: FixField.EPISODE_OVERVIEW,
    address: { seasonNumber: episode.seasonNumber, episodeNumber: episode.episodeNumber },
    anchor: captureAnchor(episode, episodes),
    state: OverrideState.ACTIVE,
  }));
}

function applyPlan(
  overrides: EpisodeOverride[],
  episodes: ListedEpisode[],
  previousEpisodes: ListedEpisode[],
): EpisodeOverride[] {
  const byId = new Map(overrides.map((override) => [override.id, override]));
  return planOverrideRelocation(overrides, { episodes, previousEpisodes }).flatMap(
    (decision): EpisodeOverride[] => {
      const override = byId.get(decision.id);
      if (!override || decision.move === OverrideMove.ARCHIVE) return [];
      if (decision.move === OverrideMove.DETACH) {
        return [{ ...override, state: OverrideState.DETACHED }];
      }
      if (decision.move === OverrideMove.KEEP) return [{ ...override, anchor: decision.anchor }];
      return [
        {
          ...override,
          address: decision.to,
          anchor: decision.anchor,
          state: OverrideState.ACTIVE,
        },
      ];
    },
  );
}

function expectOnlyOwnEpisodes(overrides: EpisodeOverride[], episodes: ListedEpisode[]): void {
  const shown = overrides.filter(({ state }) => state === OverrideState.ACTIVE);
  for (const { id, address } of shown) {
    expect(episodes.find((episode) => isSameAddress(episode, address))?.identity).toBe(id);
  }
  expect(new Set(shown.map(({ address }) => toAddressKey(address))).size).toBe(shown.length);
}

describe('episode relocation properties', () => {
  it.each([
    { days: 'follow episodes', daysStayOnNumbers: false, changes: anyChange },
    { days: 'stay on numbers', daysStayOnNumbers: true, changes: titledChange },
  ])(
    'never shows our text on another episode of a titled show when days $days',
    ({ daysStayOnNumbers, changes }) => {
      fc.assert(
        fc.property(show, fc.array(changes, { minLength: 1, maxLength: 4 }), (start, steps) => {
          let seasons = start;
          let episodes = listShow(seasons, daysStayOnNumbers);
          let overrides = placeOverrides(episodes);
          steps.forEach((step, stepNumber) => {
            const previousEpisodes = episodes;
            seasons = applyChange(seasons, step, stepNumber);
            episodes = listShow(seasons, daysStayOnNumbers);
            overrides = applyPlan(overrides, episodes, previousEpisodes);
            expectOnlyOwnEpisodes(overrides, episodes);
          });
        }),
        { numRuns: 1000 },
      );
    },
  );

  it('never shows our text on another episode when the only untitled one changes places', () => {
    fc.assert(
      fc.property(show, fc.nat(), fc.boolean(), reordering, (start, pick, sameDay, step) => {
        const count = start.flat().length;
        const untitled = start.flat()[pick % count].identity;
        const seasons = start.map((episodes) =>
          episodes.map((episode) => ({
            ...episode,
            title: episode.identity === untitled ? 'TBA' : episode.title,
            airDay: sameDay ? '2026-01-01' : episode.airDay,
          })),
        );
        const before = listShow(seasons, false);
        const after = listShow(applyChange(seasons, step, 0), false);
        expectOnlyOwnEpisodes(applyPlan(placeOverrides(before), after, before), after);
      }),
      { numRuns: 1000 },
    );
  });

  it('never shows our text on another episode when titles repeat and days follow episodes', () => {
    const namesakes = fc.uniqueArray(fc.nat(10), { minLength: 2, maxLength: 4 });
    fc.assert(
      fc.property(
        show,
        namesakes,
        fc.array(anyChange, { minLength: 1, maxLength: 4 }),
        (start, picks, steps) => {
          let index = -1;
          let seasons = start.map((episodes) =>
            episodes.map((episode) => {
              index += 1;
              return picks.includes(index) ? { ...episode, title: 'Part 1' } : episode;
            }),
          );
          let episodes = listShow(seasons, false);
          let overrides = placeOverrides(episodes);
          steps.forEach((step, stepNumber) => {
            const previousEpisodes = episodes;
            seasons = applyChange(seasons, step, stepNumber);
            episodes = listShow(seasons, false);
            overrides = applyPlan(overrides, episodes, previousEpisodes);
            expectOnlyOwnEpisodes(overrides, episodes);
          });
        },
      ),
      { numRuns: 1000 },
    );
  });

  it('keeps our text on every titled episode that still exists', () => {
    fc.assert(
      fc.property(show, anyChange, (start, step) => {
        const before = listShow(start, false);
        const after = listShow(applyChange(start, step, 0), false);
        const survivors = after.filter(({ identity }) => !identity.startsWith('new'));
        const shown = applyPlan(placeOverrides(before), after, before).filter(
          ({ state }) => state === OverrideState.ACTIVE,
        );
        expect(shown.map(({ id }) => id).sort()).toEqual(
          survivors.map(({ identity }) => identity).sort(),
        );
      }),
      { numRuns: 500 },
    );
  });

  it('never leaves two open fixes of one author on one episode', () => {
    const titles = fc.constantFrom('A', 'B', 'C', 'D', 'TBA');
    const fixes = fc.uniqueArray(
      fc.record({
        authorId: fc.constantFrom('petro', 'oksana'),
        episodeNumber: fc.integer({ min: 1, max: 6 }),
        title: titles,
      }),
      { selector: ({ authorId, episodeNumber }) => `${authorId}:${episodeNumber}` },
    );
    fc.assert(
      fc.property(fixes, fc.array(titles, { maxLength: 6 }), (openFixes, listed) => {
        const rows = openFixes.map(({ authorId, episodeNumber, title }, index): OpenEpisodeFix => ({
          id: String(index),
          authorId,
          field: FixField.EPISODE_TITLE,
          address: { seasonNumber: 1, episodeNumber },
          anchor: { originalTitle: title, titleIsUnique: true, airDay: null, seasonSize: 4 },
        }));
        const episodes = listed.map((originalTitle, index) => ({
          seasonNumber: 1,
          episodeNumber: index + 1,
          originalTitle,
          airDay: null,
        }));
        const slots = planOpenFixRelocation(rows, { episodes, previousEpisodes: [] }).map(
          (decision) => {
            const row = rows[Number(decision.id)];
            const address = decision.move === OpenFixMove.RETARGET ? decision.to : row.address;
            return `${row.authorId}:${toAddressKey(address)}`;
          },
        );
        expect(new Set(slots).size).toBe(rows.length);
      }),
      { numRuns: 1000 },
    );
  });
});
