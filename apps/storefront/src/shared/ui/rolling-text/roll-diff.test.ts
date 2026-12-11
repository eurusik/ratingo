import { rollDiff, rollingDigitCount } from './roll-diff';

describe('rollDiff', () => {
  it('rolls only the digit that changed', () => {
    expect(rollDiff('С4 · Е9', 'С4 · Е8')).toEqual([
      { kind: 'text', text: 'С' },
      { kind: 'text', text: '4' },
      { kind: 'text', text: ' · Е' },
      { kind: 'digit', now: '9', was: '8', order: 0, slot: 'kept' },
    ]);
  });

  it('grows a slot when a digit is added and staggers every changed digit', () => {
    const parts = rollDiff('С4 · Е10', 'С4 · Е9')!;
    expect(parts.slice(-2)).toEqual([
      { kind: 'digit', now: '1', was: '', order: 0, slot: 'grow' },
      { kind: 'digit', now: '0', was: '9', order: 1, slot: 'kept' },
    ]);
    expect(rollingDigitCount(parts)).toBe(2);
  });

  it('closes a slot when a digit goes away', () => {
    expect(rollDiff('С4 · Е9', 'С4 · Е10')!.slice(-2)).toEqual([
      { kind: 'digit', now: '', was: '1', order: 0, slot: 'vanish' },
      { kind: 'digit', now: '9', was: '0', order: 1, slot: 'kept' },
    ]);
  });

  it('gives up when the words around the digits change', () => {
    expect(rollDiff('Наздогнав', 'Ще 2 серії')).toBeNull();
    expect(rollDiff('S5 E1', 'С4 · Е10')).toBeNull();
  });
});
