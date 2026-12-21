import { toReactor } from './reactor-row.mapper';

describe('toReactor', () => {
  const row = {
    user_id: 'user-1',
    username: 'marta',
    avatar_url: null,
    reactions: ['laugh', 'heart', 'dislike'],
  };

  it('parses a timestamp string from a raw query into a Date', () => {
    const reactor = toReactor({ ...row, reacted_at: '2026-12-13 10:30:00.123+00' });

    expect(reactor.reactedAt.toISOString()).toBe('2026-12-13T10:30:00.123Z');
  });

  it('keeps a Date as it is', () => {
    const reactedAt = new Date('2026-12-13T10:30:00.123Z');
    expect(toReactor({ ...row, reacted_at: reactedAt }).reactedAt).toBe(reactedAt);
  });

  it('drops unknown reaction kinds and maps the user', () => {
    expect(toReactor({ ...row, reacted_at: '2026-12-13T10:30:00Z' })).toMatchObject({
      user: { id: 'user-1', username: 'marta', avatarUrl: null },
      reactions: ['laugh', 'heart'],
    });
  });
});
