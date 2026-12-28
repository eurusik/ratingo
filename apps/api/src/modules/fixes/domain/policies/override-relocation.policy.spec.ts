import { FixField } from '../constants/fix.constants';
import { DetachReason, OverrideState } from '../constants/override.constants';
import type { EpisodeOverride } from '../entities/anchored-row.entity';
import type { SourceEpisode } from '../entities/episode-anchor.entity';
import type { EpisodeAddress } from '../entities/episode-address.entity';

import {
  OverrideMove,
  planOverrideRelocation,
  type OverrideDecision,
} from './override-relocation.policy';

function season(...titles: (string | null)[]): SourceEpisode[] {
  return titles.map((originalTitle, index) => ({
    seasonNumber: 2,
    episodeNumber: index + 1,
    originalTitle,
    airDay: `2026-01-0${index + 1}`,
  }));
}

function override(
  id: string,
  episodeNumber: number,
  originalTitle: string | null,
  overrides: Partial<EpisodeOverride> = {},
): EpisodeOverride {
  return {
    id,
    field: FixField.EPISODE_OVERVIEW,
    address: { seasonNumber: 2, episodeNumber },
    anchor: {
      originalTitle,
      titleIsUnique: true,
      airDay: `2026-01-0${episodeNumber}`,
      seasonSize: 3,
    },
    state: OverrideState.ACTIVE,
    ...overrides,
  };
}

function plan(
  overrides: EpisodeOverride[],
  episodes: SourceEpisode[],
  previousEpisodes: SourceEpisode[] = [],
): Record<string, OverrideDecision> {
  return Object.fromEntries(
    planOverrideRelocation(overrides, { episodes, previousEpisodes }).map((decision) => [
      decision.id,
      decision,
    ]),
  );
}

const at = (episodeNumber: number): EpisodeAddress => ({ seasonNumber: 2, episodeNumber });

describe('planOverrideRelocation', () => {
  it('keeps values in place and refreshes what identifies the episode', () => {
    const { a } = plan([override('a', 1, 'Sundae')], season('Sundae', 'Pop'));

    expect(a).toEqual({
      move: OverrideMove.KEEP,
      id: 'a',
      anchor: { originalTitle: 'Sundae', titleIsUnique: true, airDay: '2026-01-01', seasonSize: 2 },
    });
  });

  it('does not refresh a weak match', () => {
    const anchor = { originalTitle: null, titleIsUnique: false, airDay: null, seasonSize: 2 };
    const { a } = plan([override('a', 1, null, { anchor })], season('Episode 1', 'Episode 2'));

    expect(a).toEqual({ move: OverrideMove.KEEP, id: 'a', anchor });
  });

  it('shifts a chain by one', () => {
    const decisions = plan(
      [override('a', 1, 'Honeydew'), override('b', 2, 'Pop'), override('c', 3, 'Fishes')],
      season('Special', 'Honeydew', 'Pop', 'Fishes'),
    );

    expect(decisions.a).toEqual({
      move: OverrideMove.RELOCATE,
      id: 'a',
      to: at(2),
      anchor: {
        originalTitle: 'Honeydew',
        titleIsUnique: true,
        airDay: '2026-01-02',
        seasonSize: 4,
      },
      leavesStaleText: true,
    });
    expect(decisions.b).toMatchObject({ move: OverrideMove.RELOCATE, to: at(3) });
    expect(decisions.c).toMatchObject({ move: OverrideMove.RELOCATE, to: at(4) });
  });

  it('swaps two episodes', () => {
    const decisions = plan(
      [override('a', 1, 'Honeydew'), override('b', 2, 'Pop')],
      season('Pop', 'Honeydew'),
    );

    expect(decisions.a).toMatchObject({ move: OverrideMove.RELOCATE, to: at(2) });
    expect(decisions.b).toMatchObject({ move: OverrideMove.RELOCATE, to: at(1) });
  });

  it('moves the title and the overview of one episode independently', () => {
    const decisions = plan(
      [
        override('overview', 1, 'Honeydew'),
        override('title', 1, 'Honeydew', { field: FixField.EPISODE_TITLE }),
        override('settled', 2, 'Honeydew', { field: FixField.EPISODE_TITLE }),
      ],
      season('Special', 'Honeydew'),
    );

    expect(decisions.overview).toMatchObject({ move: OverrideMove.RELOCATE, to: at(2) });
    expect(decisions.title).toMatchObject({
      move: OverrideMove.DETACH,
      reason: DetachReason.ANCHOR_CONFLICT,
    });
    expect(decisions.settled).toMatchObject({ move: OverrideMove.KEEP });
  });

  it('detaches both values that point at one episode', () => {
    const decisions = plan(
      [override('a', 1, 'Honeydew'), override('b', 2, 'Honeydew')],
      season('Special', 'Pop', 'Honeydew'),
    );

    for (const id of ['a', 'b']) {
      expect(decisions[id]).toEqual({
        move: OverrideMove.DETACH,
        id,
        reason: DetachReason.ANCHOR_CONFLICT,
        leavesStaleText: true,
      });
    }
  });

  it('names why a value lost its episode', () => {
    const decisions = plan(
      [
        override('gone', 3, 'Forks'),
        override('replaced', 1, 'Honeydew'),
        override('unclear', 2, null, {
          anchor: {
            originalTitle: null,
            titleIsUnique: false,
            airDay: '2026-01-01',
            seasonSize: 2,
          },
        }),
      ],
      season('Pop', 'Episode 2'),
      season('Honeydew', 'Episode 2', 'Pop'),
    );

    expect(decisions.gone).toMatchObject({
      reason: DetachReason.TARGET_GONE,
      leavesStaleText: false,
    });
    expect(decisions.replaced).toMatchObject({
      reason: DetachReason.ANCHOR_MISMATCH,
      leavesStaleText: true,
    });
    expect(decisions.unclear).toMatchObject({
      reason: DetachReason.ANCHOR_SUSPECT,
      leavesStaleText: true,
    });
  });

  it('brings a detached value back when its episode returns', () => {
    const detached = override('a', 3, 'Forks', { state: OverrideState.DETACHED });

    expect(plan([detached], season('Sundae', 'Pop')).a).toEqual({
      move: OverrideMove.KEEP,
      id: 'a',
      anchor: detached.anchor,
    });
    expect(plan([detached], season('Sundae', 'Pop', 'Forks')).a).toMatchObject({
      move: OverrideMove.REATTACH,
      to: at(3),
    });
  });

  it('leaves a detached value aside when its episode already has another one', () => {
    const decisions = plan(
      [override('old', 3, 'Forks', { state: OverrideState.DETACHED }), override('new', 3, 'Forks')],
      season('Sundae', 'Pop', 'Forks'),
    );

    expect(decisions.old).toMatchObject({ move: OverrideMove.KEEP });
    expect(decisions.new).toMatchObject({ move: OverrideMove.KEEP });
  });

  it('does not let an old detached value hide the one on the site', () => {
    const decisions = plan(
      [
        override('old', 1, 'Honeydew', { state: OverrideState.DETACHED }),
        override('live', 1, 'Honeydew'),
      ],
      season('Special', 'Honeydew'),
    );

    expect(decisions.live).toMatchObject({ move: OverrideMove.RELOCATE, to: at(2) });
    expect(decisions.old).toMatchObject({ move: OverrideMove.KEEP });
  });

  it('does not pick one of two detached values for the same episode', () => {
    const decisions = plan(
      [
        override('a', 1, 'Honeydew', { state: OverrideState.DETACHED }),
        override('b', 2, 'Honeydew', { state: OverrideState.DETACHED }),
      ],
      season('Special', 'Honeydew'),
    );

    expect(decisions.a).toMatchObject({ move: OverrideMove.KEEP });
    expect(decisions.b).toMatchObject({ move: OverrideMove.KEEP });
  });

  describe('rows without our value', () => {
    const released = { state: OverrideState.RELEASED } as const;

    it('follow their episode', () => {
      expect(
        plan([override('a', 1, 'Honeydew', released)], season('Special', 'Honeydew')).a,
      ).toMatchObject({ move: OverrideMove.RELOCATE, to: at(2) });
    });

    it('give the place to a value that arrives', () => {
      const decisions = plan(
        [override('value', 1, 'Honeydew'), override('empty', 2, 'Honeydew', released)],
        season('Special', 'Honeydew'),
      );

      expect(decisions.value).toMatchObject({ move: OverrideMove.RELOCATE, to: at(2) });
      expect(decisions.empty).toMatchObject({ move: OverrideMove.ARCHIVE });
    });

    it('stay when two values fight over their place and neither wins', () => {
      const decisions = plan(
        [override('a', 1, 'Pop'), override('b', 3, 'Pop'), override('empty', 2, 'Pop', released)],
        season('Special', 'Pop', 'Other'),
      );

      expect(decisions.a).toMatchObject({ move: OverrideMove.DETACH });
      expect(decisions.b).toMatchObject({ move: OverrideMove.DETACH });
      expect(decisions.empty).toMatchObject({ move: OverrideMove.KEEP });
    });

    it('are archived when their episode is lost', () => {
      expect(plan([override('a', 3, 'Forks', released)], season('Sundae')).a).toEqual({
        move: OverrideMove.ARCHIVE,
        id: 'a',
        leavesStaleText: false,
      });
    });
  });
});
