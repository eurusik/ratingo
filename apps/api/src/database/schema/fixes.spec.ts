import {
  FixEntityKind,
  FixReviewMode,
  FixState,
  SourceChangeRule,
} from '@/modules/fixes/domain/constants/fix.constants';
import { ModerationRole } from '@/modules/fixes/domain/constants/moderation.constants';
import { OverrideState } from '@/modules/fixes/domain/constants/override.constants';

import { catalogFixes, catalogOverrides, catalogRevisions, moderationRoles } from './fixes';

describe('fixes tables', () => {
  it.each([
    ['fix entity', catalogFixes.entityKind, FixEntityKind],
    ['override entity', catalogOverrides.entityKind, FixEntityKind],
    ['revision entity', catalogRevisions.entityKind, FixEntityKind],
    ['fix state', catalogFixes.state, FixState],
    ['review mode', catalogFixes.reviewMode, FixReviewMode],
    ['override state', catalogOverrides.state, OverrideState],
    ['source change rule', catalogOverrides.onSourceChange, SourceChangeRule],
  ])('accept every value the domain can write: %s', (_, column, values) => {
    expect(column.enumValues).toEqual(expect.arrayContaining(Object.values(values)));
  });

  it('keep the admin out of the granted roles, because that role lives in users', () => {
    expect(moderationRoles.role.enumValues).toContain(ModerationRole.MODERATOR);
    expect(moderationRoles.role.enumValues).not.toContain(ModerationRole.ADMIN);
  });
});
