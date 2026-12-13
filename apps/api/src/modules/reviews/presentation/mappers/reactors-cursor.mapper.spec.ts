import { decodeReactorsCursor, encodeReactorsCursor } from './reactors-cursor.mapper';

describe('reactors cursor', () => {
  it('round-trips the position', () => {
    const cursor = {
      reactedAt: new Date('2026-12-13T10:30:00.123Z'),
      userId: '123e4567-e89b-12d3-a456-426614174000',
    };
    expect(decodeReactorsCursor(encodeReactorsCursor(cursor))).toEqual(cursor);
  });

  const encode = (raw: string): string => Buffer.from(raw).toString('base64url');
  const userId = '123e4567-e89b-12d3-a456-426614174000';

  it.each([
    '',
    'garbage',
    encode('2026-12-13T10:30:00.000Z|not-a-uuid'),
    encode(`0|${userId}`),
    encode(`2026-12-13|${userId}`),
    encode(`2026-02-30T10:30:00.000Z|${userId}`),
    encode(`2026-12-13T10:30:00.000Z|${userId}|extra`),
  ])('rejects %p with a 400', (value) => {
    expect(() => decodeReactorsCursor(value)).toThrow(
      expect.objectContaining({ code: 'INVALID_INPUT' }),
    );
  });
});
