import { FixField, FixFlag } from '../constants/fix.constants';
import type { OpenEpisodeFix } from '../entities/anchored-row.entity';
import type { SourceEpisode } from '../entities/episode-anchor.entity';

import { OpenFixMove, planOpenFixRelocation } from './open-fix-relocation.policy';

function season(...titles: string[]): SourceEpisode[] {
  return titles.map((originalTitle, index) => ({
    seasonNumber: 1,
    episodeNumber: index + 1,
    originalTitle,
    airDay: null,
  }));
}

function fix(
  id: string,
  episodeNumber: number,
  originalTitle: string,
  authorId: string | null = 'petro',
): OpenEpisodeFix {
  return {
    id,
    authorId,
    field: FixField.EPISODE_TITLE,
    address: { seasonNumber: 1, episodeNumber },
    anchor: { originalTitle, titleIsUnique: true, airDay: null, seasonSize: 3 },
  };
}

function plan(fixes: OpenEpisodeFix[], episodes: SourceEpisode[]): [string, string | number][] {
  return planOpenFixRelocation(fixes, { episodes, previousEpisodes: [] }).map((decision) => {
    if (decision.move === OpenFixMove.RETARGET) return [decision.id, decision.to.episodeNumber];
    return [decision.id, decision.move === OpenFixMove.FLAG ? decision.flag : decision.move];
  });
}

describe('planOpenFixRelocation', () => {
  it('follows a shifted chain and a swap', () => {
    expect(plan([fix('a', 1, 'A'), fix('b', 2, 'B')], season('Special', 'A', 'B'))).toEqual([
      ['a', 2],
      ['b', 3],
    ]);
    expect(plan([fix('a', 1, 'A'), fix('b', 2, 'B')], season('B', 'A'))).toEqual([
      ['a', 2],
      ['b', 1],
    ]);
  });

  it('flags a fix whose episode disappeared', () => {
    expect(plan([fix('a', 3, 'C')], season('A', 'B'))).toEqual([['a', FixFlag.TARGET_GONE]]);
  });

  it('does not put two fixes of one author on one episode', () => {
    expect(plan([fix('stays', 2, 'A'), fix('comes', 1, 'A')], season('Special', 'A'))).toEqual([
      ['stays', OpenFixMove.KEEP],
      ['comes', FixFlag.TARGET_CHANGED],
    ]);
  });

  it('stops a whole chain when its head cannot move', () => {
    expect(
      plan(
        [fix('settled', 3, 'B'), fix('b', 2, 'B'), fix('a', 1, 'A')],
        season('Special', 'A', 'B'),
      ),
    ).toEqual([
      ['settled', OpenFixMove.KEEP],
      ['b', FixFlag.TARGET_CHANGED],
      ['a', FixFlag.TARGET_CHANGED],
    ]);
  });

  it('treats a fix that lost its episode as still standing at its old number', () => {
    expect(plan([fix('lost', 2, 'Lost'), fix('a', 1, 'A')], season('Special', 'A'))).toEqual([
      ['lost', FixFlag.TARGET_GONE],
      ['a', FixFlag.TARGET_CHANGED],
    ]);
  });

  it('lets different authors and deleted accounts share an episode', () => {
    expect(
      plan(
        [
          fix('petro', 2, 'A'),
          fix('oksana', 1, 'A', 'oksana'),
          fix('deleted', 1, 'A', null),
          fix('deleted too', 1, 'A', null),
        ],
        season('Special', 'A'),
      ),
    ).toEqual([
      ['petro', OpenFixMove.KEEP],
      ['oksana', 2],
      ['deleted', 2],
      ['deleted too', 2],
    ]);
  });
});
