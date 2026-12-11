import { CAST_LIMIT } from '../model/credits';
import { CAST_CARD_DESKTOP_VISIBILITY, castFooterVisibility } from './cast-row-layout';

describe('cast row layout', () => {
  it('has a desktop visibility rule for every card the title page can show', () => {
    expect(CAST_CARD_DESKTOP_VISIBILITY).toHaveLength(CAST_LIMIT);
  });

  it('always shows the link when the title has more cast than the row', () => {
    expect(castFooterVisibility(10, true)).toBe('');
  });

  it('shows the link only on a desktop row too narrow for the last card', () => {
    expect(castFooterVisibility(4, false)).toBe('hidden md:@max-[34rem]:flex');
  });
});
