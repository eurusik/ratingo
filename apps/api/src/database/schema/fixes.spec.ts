import {
  FixEntityKind,
  FixReviewMode,
  FixState,
  SourceChangeRule,
} from '@/modules/fixes/domain/constants/fix.constants';
import { ImageKind, ImageOrigin } from '@/modules/fixes/domain/constants/image.constants';
import { OverrideState } from '@/modules/fixes/domain/constants/override.constants';
import { ModerationRole } from '@/modules/shared/moderation-roles/domain';

import {
  catalogFixes,
  catalogImages,
  catalogOverrides,
  catalogRevisions,
  moderationRoles,
} from './fixes';

describe('fixes tables', () => {
  it.each([
    ['fix entity', catalogFixes.entityKind, FixEntityKind],
    ['override entity', catalogOverrides.entityKind, FixEntityKind],
    ['revision entity', catalogRevisions.entityKind, FixEntityKind],
    ['fix state', catalogFixes.state, FixState],
    ['review mode', catalogFixes.reviewMode, FixReviewMode],
    ['override state', catalogOverrides.state, OverrideState],
    ['image kind', catalogImages.kind, ImageKind],
    ['image origin', catalogImages.origin, ImageOrigin],
    ['source change rule', catalogOverrides.onSourceChange, SourceChangeRule],
  ])('accept every value the domain can write: %s', (_, column, values) => {
    expect(column.enumValues).toEqual(expect.arrayContaining(Object.values(values)));
  });

  it('keep the admin out of the granted roles, because that role lives in users', () => {
    expect(moderationRoles.role.enumValues).toContain(ModerationRole.MODERATOR);
    expect(moderationRoles.role.enumValues).not.toContain(ModerationRole.ADMIN);
  });
});
