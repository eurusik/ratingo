import { ModerationRole } from '@/modules/shared/moderation-roles/domain';

import { ModerationAction } from '../constants/moderation.constants';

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
      canAnswerAppeal({
        appealAuthorId: 'petro',
        responderId: 'olena',
        decidedById: 'olena',
        activeModeratorIds,
      }),
    ).toBe(false);
    expect(
      canAnswerAppeal({
        appealAuthorId: 'petro',
        responderId: 'taras',
        decidedById: 'olena',
        activeModeratorIds,
      }),
    ).toBe(true);
  });

  it('lets the only moderator answer for their own decision', () => {
    expect(
      canAnswerAppeal({
        appealAuthorId: 'petro',
        responderId: 'olena',
        decidedById: 'olena',
        activeModeratorIds: ['olena'],
      }),
    ).toBe(true);
  });

  it('never lets moderators answer their own appeal', () => {
    const appeal = { appealAuthorId: 'taras', decidedById: 'olena' };
    const activeModeratorIds = ['olena', 'taras'];

    expect(canAnswerAppeal({ ...appeal, responderId: 'taras', activeModeratorIds })).toBe(false);
    expect(canAnswerAppeal({ ...appeal, responderId: 'olena', activeModeratorIds })).toBe(true);
    expect(
      canAnswerAppeal({
        ...appeal,
        responderId: 'olena',
        activeModeratorIds: [...activeModeratorIds, 'ivan'],
      }),
    ).toBe(false);
  });

  it('refuses a person who is not an active moderator', () => {
    expect(
      canAnswerAppeal({
        appealAuthorId: 'petro',
        responderId: 'guest',
        decidedById: 'olena',
        activeModeratorIds: [],
      }),
    ).toBe(false);
  });
});
