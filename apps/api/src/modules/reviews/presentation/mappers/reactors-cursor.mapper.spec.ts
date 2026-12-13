import { decodeReactorsCursor, encodeReactorsCursor } from './reactors-cursor.mapper';

describe('reactors cursor', () => {
  it('round-trips the position', () => {
    const cursor = {
      reactedAt: new Date('2026-12-13T10:30:00.123Z'),
      userId: '123e4567-e89b-12d3-a456-426614174000',
    };
    expect(decodeReactorsCursor(encodeReactorsCursor(cursor))).toEqual(cursor);
  });

  it.each(['', 'garbage', Buffer.from('2026-12-13T10:30:00Z|not-a-uuid').toString('base64url')])(
    'rejects %p with a 400',
    (value) => {
      expect(() => decodeReactorsCursor(value)).toThrow(
        expect.objectContaining({ code: 'INVALID_INPUT' }),
      );
    },
  );
});
