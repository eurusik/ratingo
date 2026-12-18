import { isTitleNotification } from '../title-notification';

const base = {
  id: 'n',
  payload: null,
  isRead: false,
  createdAt: '2026-12-15T10:00:00Z',
} as const;

describe('isTitleNotification', () => {
  it('keeps notifications about a title', () => {
    expect(
      isTitleNotification({
        ...base,
        trigger: 'new_season',
        mediaSummary: { id: 'm', type: 'show', title: 'Ведмідь', slug: 'the-bear', poster: null },
      }),
    ).toBe(true);
  });

  it('drops the import review, which this site has no page for', () => {
    expect(isTitleNotification({ ...base, trigger: 'import_review', mediaSummary: null })).toBe(
      false,
    );
  });
});
