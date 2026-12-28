import { RevisionOrigin, type RevisionOriginType } from '../constants/override.constants';

import { planRewind, type RevisionLink } from './revision-history.policy';

const { DIRECT, REVERT, RELOCATE } = RevisionOrigin;

function toHistory(
  ...steps: (RevisionOriginType | [typeof REVERT, number])[]
): RevisionLink[] {
  return steps.map((step, index) => ({
    seq: index + 1,
    origin: Array.isArray(step) ? step[0] : step,
    restoresBeforeSeq: Array.isArray(step) ? step[1] : null,
  }));
}

describe('planRewind', () => {
  it('removes only the latest change', () => {
    expect(planRewind(toHistory(DIRECT, DIRECT), 2)).toEqual({
      cancelledSeqs: [2],
      returnedSeqs: [],
    });
  });

  it('removes a change with everything made on top of it', () => {
    expect(planRewind(toHistory(DIRECT, DIRECT, RELOCATE, DIRECT), 2)).toEqual({
      cancelledSeqs: [2, 4],
      returnedSeqs: [],
    });
  });

  it('brings back what an earlier revert removed', () => {
    expect(planRewind(toHistory(DIRECT, DIRECT, DIRECT, [REVERT, 2]), 4)).toEqual({
      cancelledSeqs: [4],
      returnedSeqs: [2, 3],
    });
  });

  it('has nothing to remove when the change is reverted already', () => {
    expect(planRewind(toHistory(DIRECT, DIRECT, [REVERT, 1]), 2)).toBeNull();
  });

  it.each([
    ['a move of an episode', 2],
    ['a change that does not exist', 9],
  ])('does not revert %s', (_, seq) => {
    expect(planRewind(toHistory(DIRECT, RELOCATE), seq)).toBeNull();
  });

  it('reads the history in any order', () => {
    expect(planRewind(toHistory(DIRECT, DIRECT, DIRECT).reverse(), 2)?.cancelledSeqs).toEqual([
      2, 3,
    ]);
  });
});
