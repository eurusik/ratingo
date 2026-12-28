import { ModerationAction, ModerationRole } from '../constants/moderation.constants';

import { canAnswerAppeal, canModerate } from './moderation-access.policy';

describe('canModerate', () => {
  it.each([
    [ModerationAction.SUBMIT_FIX, true, true, true],
    [ModerationAction.PUBLISH_DIRECTLY, false, true, true],
    [ModerationAction.REVIEW, false, true, true],
    [ModerationAction.MANAGE_MODERATORS, false, false, true],
  ])('answers for %s', (action, viewer, moderator, admin) => {
    expect(canModerate(null, action)).toBe(viewer);
    expect(canModerate(ModerationRole.MODERATOR, action)).toBe(moderator);
    expect(canModerate(ModerationRole.ADMIN, action)).toBe(admin);
  });
});

describe('canAnswerAppeal', () => {
  it('sends the appeal to someone else while there is someone else', () => {
    const activeModeratorIds = ['olena', 'taras'];

    expect(
      canAnswerAppeal({ responderId: 'olena', decidedById: 'olena', activeModeratorIds }),
    ).toBe(false);
    expect(
      canAnswerAppeal({ responderId: 'taras', decidedById: 'olena', activeModeratorIds }),
    ).toBe(true);
  });

  it('lets the only moderator answer for their own decision', () => {
    expect(
      canAnswerAppeal({
        responderId: 'olena',
        decidedById: 'olena',
        activeModeratorIds: ['olena'],
      }),
    ).toBe(true);
  });

  it('refuses a person who is not an active moderator', () => {
    expect(
      canAnswerAppeal({ responderId: 'guest', decidedById: 'olena', activeModeratorIds: [] }),
    ).toBe(false);
  });
});
