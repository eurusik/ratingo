import { AnchorVerdict, type AnchorVerdictType } from '../constants/override.constants';
import type { EpisodeAnchor, SourceEpisode } from '../entities/episode-anchor.entity';

import {
  captureAnchor,
  checkAnchor,
  listEpisodesAfterWrite,
  refreshAnchor,
} from './episode-anchor.policy';

function episode(
  episodeNumber: number,
  originalTitle: string | null,
  airDay: string | null = null,
  seasonNumber = 1,
): SourceEpisode {
  return { seasonNumber, episodeNumber, originalTitle, airDay };
}

const FOURTH = { seasonNumber: 1, episodeNumber: 4 };
const honeydew: EpisodeAnchor = {
  originalTitle: 'Honeydew',
  titleIsUnique: true,
  airDay: '2026-01-04',
  seasonSize: 2,
};
const untitled: EpisodeAnchor = { ...honeydew, originalTitle: null, titleIsUnique: false };
const partOne: EpisodeAnchor = { ...honeydew, originalTitle: 'Part 1', titleIsUnique: false };

function check(
  anchor: EpisodeAnchor,
  episodes: SourceEpisode[],
  previousEpisodes: SourceEpisode[] = [],
): [AnchorVerdictType, number | null] {
  const { verdict, foundAt } = checkAnchor(anchor, FOURTH, { episodes, previousEpisodes });
  return [verdict, foundAt?.episodeNumber ?? null];
}

describe('checkAnchor', () => {
  it('rule 1: the episode is gone', () => {
    expect(check(honeydew, [episode(5, 'Pop')])).toEqual([AnchorVerdict.GONE, null]);
  });

  it('rule 1: the episode is gone and only its namesake is left', () => {
    expect(check(partOne, [episode(5, 'Part 1')])).toEqual([AnchorVerdict.GONE, null]);
  });

  it('rule 1: the episode is gone from here but known elsewhere', () => {
    expect(check(honeydew, [episode(5, 'Honeydew')])).toEqual([AnchorVerdict.GONE, 5]);
  });

  it('rule 2: the title is here, even with a corrected day', () => {
    expect(check(honeydew, [episode(4, ' honeydew ', '2026-02-01'), episode(5, 'Pop')])).toEqual([
      AnchorVerdict.MATCH,
      4,
    ]);
  });

  it('rule 3: the title moved, even when days stay on numbers', () => {
    expect(check(honeydew, [episode(4, 'Special', '2026-01-04'), episode(5, 'Honeydew')])).toEqual([
      AnchorVerdict.MISMATCH,
      5,
    ]);
  });

  describe('when several episodes have the same title', () => {
    const before = [episode(2, 'Part 1', '2026-01-02'), episode(4, 'Part 1', '2026-01-04')];

    it.each([
      ['another real title', 'A new one'],
      ['no real title', 'TBA'],
    ])('notices that ours moved and left the number and the day to one with %s', (_, title) => {
      const after = [before[0], episode(4, title, '2026-01-04'), episode(5, 'Part 1')];

      expect(check(partOne, after, before)).toEqual([AnchorVerdict.MISMATCH, null]);
    });

    it('does not take a namesake for a renamed or deleted episode', () => {
      const after = [before[0], episode(4, 'Melon', '2026-03-01'), episode(5, 'Pop')];

      expect(check(partOne, after, before)).toEqual([AnchorVerdict.MISMATCH, null]);
    });

    it('still sees that the source renamed only ours', () => {
      const after = [before[0], episode(4, 'Melon', '2026-01-04')];

      expect(check(partOne, after, before)).toEqual([AnchorVerdict.MATCH, null]);
    });

    it.each([
      ['a titled episode', honeydew, 'Honeydew'],
      ['an untitled episode', untitled, 'TBA'],
    ])('notices that one of them took the place and the day of %s', (_, anchor, title) => {
      const taken = [before[0], episode(4, title, '2026-01-04'), episode(5, 'Part 1')];
      const after = [before[0], episode(4, 'Part 1', '2026-01-04')];

      expect(check(anchor, after, taken)).toEqual([AnchorVerdict.MISMATCH, null]);
    });

    it('stays when nothing changed', () => {
      expect(check(partOne, before, before)).toEqual([AnchorVerdict.MATCH, null]);
    });
  });

  it('rule 4: the source renamed the episode', () => {
    expect(
      check(
        honeydew,
        [episode(4, 'Melon', '2026-01-04'), episode(5, 'Pop', '2026-01-11')],
        [episode(4, 'Honeydew'), episode(5, 'Pop')],
      ),
    ).toEqual([AnchorVerdict.MATCH, null]);
  });

  it('rule 5: a neighbour took the number and the day of a deleted episode', () => {
    expect(
      check(
        honeydew,
        [episode(4, 'Pop', '2026-01-04'), episode(5, 'Fishes', '2026-01-11')],
        [episode(4, 'Honeydew'), episode(5, 'Pop'), episode(6, 'Fishes')],
      ),
    ).toEqual([AnchorVerdict.MISMATCH, null]);
  });

  it('rule 5: another title on another day', () => {
    expect(check(honeydew, [episode(4, 'Melon', '2026-03-01')])).toEqual([
      AnchorVerdict.MISMATCH,
      null,
    ]);
  });

  it('rule 7: no titles to trust, the day is the same', () => {
    expect(
      check(honeydew, [episode(4, 'TBA', '2026-01-04'), episode(5, 'Pop', '2026-01-11')]),
    ).toEqual([AnchorVerdict.MATCH, null]);
  });

  it('rule 8: no titles to trust, the day belongs to another episode', () => {
    expect(
      check(untitled, [episode(4, 'Episode 4', '2026-01-01'), episode(5, null, '2026-01-04')]),
    ).toEqual([AnchorVerdict.SUSPECT, null]);
  });

  it('rule 9: a season released in one day keeps its size', () => {
    expect(
      check(untitled, [episode(4, 'Episode 4', '2026-01-04'), episode(5, null, '2026-01-04')]),
    ).toEqual([AnchorVerdict.WEAK_MATCH, null]);
  });

  it('rule 10: a season released in one day changed its size', () => {
    expect(check(untitled, [episode(4, 'Episode 4')])).toEqual([AnchorVerdict.SUSPECT, null]);
  });

  it.each(['2026-01-04', '2026-03-01'])(
    'rule 6: an untitled episode gave its number to a known neighbour aired on %s',
    (airDay) => {
      expect(
        check(
          untitled,
          [episode(4, 'Pop', airDay), episode(5, 'TBA', '2026-01-11')],
          [episode(4, 'TBA', airDay), episode(5, 'Pop', '2026-01-11')],
        ),
      ).toEqual([AnchorVerdict.MISMATCH, null]);
    },
  );

  it('rule 7: an untitled episode got its real title', () => {
    expect(
      check(
        untitled,
        [episode(4, 'Honeydew', '2026-01-04'), episode(5, 'Pop', '2026-01-11')],
        [episode(4, 'TBA', '2026-01-04'), episode(5, 'Pop', '2026-01-11')],
      ),
    ).toEqual([AnchorVerdict.MATCH, null]);
  });

  it('does not trust a title that two episodes share', () => {
    expect(check(honeydew, [episode(4, 'Honeydew'), episode(5, 'Honeydew')])).toEqual([
      AnchorVerdict.WEAK_MATCH,
      null,
    ]);
  });
});

describe('listEpisodesAfterWrite', () => {
  it('drops ghosts of whole and removed seasons and keeps the rest', () => {
    const stored = [
      episode(1, 'A'),
      episode(2, 'Ghost'),
      episode(1, 'B', null, 2),
      episode(2, 'Old', null, 2),
      episode(1, 'C', null, 3),
    ];

    expect(
      listEpisodesAfterWrite(stored, {
        episodes: [episode(1, 'A'), episode(2, 'New', null, 2)],
        completeSeasons: [1],
        removedSeasons: [3],
      }),
    ).toEqual([episode(1, 'B', null, 2), episode(1, 'A'), episode(2, 'New', null, 2)]);
  });
});

describe('anchor capture', () => {
  it('ignores placeholder titles and counts the season', () => {
    expect(
      captureAnchor(FOURTH, [episode(4, 'Episode 4', '2026-01-04'), episode(5, 'Pop')]),
    ).toEqual({ originalTitle: null, titleIsUnique: false, airDay: '2026-01-04', seasonSize: 2 });
  });

  it('keeps what it knew when the source sends less', () => {
    expect(refreshAnchor(honeydew, FOURTH, [episode(4, 'TBA')])).toEqual({
      ...honeydew,
      titleIsUnique: true,
      seasonSize: 1,
    });
  });
});
