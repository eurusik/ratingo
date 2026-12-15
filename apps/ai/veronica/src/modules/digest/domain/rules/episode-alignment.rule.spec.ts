import { DIGEST_THRESHOLDS } from '../../../../config/digest.config';
import { DigestBlock } from '../constants/digest-block.constants';
import { DigestLevel } from '../constants/digest-level.constants';
import type { AlignedShow } from '../entities/snapshot';
import { evaluateEpisodeAlignment } from './episode-alignment.rule';

const show = (title: string, aired: number, paired: number, followers = 0): AlignedShow => ({
  title,
  aired,
  paired,
  followers,
});

describe('evaluateEpisodeAlignment', () => {
  it('stays quiet when every aligned show has enough pairs', () => {
    expect(
      evaluateEpisodeAlignment(
        { aligned: 30, incomplete: [show('Злюки бобри', 123, 120)] },
        DIGEST_THRESHOLDS,
      ),
    ).toEqual({ items: [], facts: [] });
  });

  it('ignores shows with too few aired episodes to judge', () => {
    const outcome = evaluateEpisodeAlignment(
      { aligned: 3, incomplete: [show('Пілот', 2, 0)] },
      DIGEST_THRESHOLDS,
    );

    expect(outcome.items).toEqual([]);
  });

  it('notes low coverage in the jobs block, most followed shows first', () => {
    const outcome = evaluateEpisodeAlignment(
      {
        aligned: 40,
        incomplete: [
          show('Bolek i Lolek', 23, 7, 1),
          show('Голос країни', 181, 40, 9),
          show('Reksio', 57, 10, 1),
          show('Майже добре', 10, 9, 50),
          show('Ще одне', 20, 2, 0),
        ],
      },
      DIGEST_THRESHOLDS,
    );

    expect(outcome.items).toHaveLength(1);
    expect(outcome.items[0]).toMatchObject({
      id: 'episode-alignment-low-coverage',
      block: DigestBlock.JOBS,
      level: DigestLevel.NOTE,
    });
    expect(outcome.items[0].advice).toContain(
      'у 4 серіалів пар мало: «Голос країни» (40 з 181 серій), «Reksio» (10 з 57 серій), «Bolek i Lolek» (7 з 23 серій)',
    );
    expect(outcome.facts.map(({ current }) => current)).toEqual([40, 4]);
  });
});
