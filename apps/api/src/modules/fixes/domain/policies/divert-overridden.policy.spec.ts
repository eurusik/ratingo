import { divertOverridden } from './divert-overridden.policy';

const previous = { title: 'Виделки', overview: 'Річі стажується.' };

describe('divertOverridden', () => {
  it('keeps our text in the column and hands over the text of the source', () => {
    expect(
      divertOverridden(
        { previous, next: { title: 'Вилки', overview: 'Річі вчиться.' } },
        { title: 'Виделки' },
      ),
    ).toEqual({
      next: { title: 'Виделки', overview: 'Річі вчиться.' },
      sourceValues: { title: 'Вилки' },
    });
  });

  it('learns nothing when the source only repeats what was read', () => {
    expect(divertOverridden({ previous, next: previous }, { title: 'Виделки' })).toEqual({
      next: previous,
      sourceValues: {},
    });
  });

  it.each([null, ''])('protects our text from an empty source value %j', (title) => {
    expect(
      divertOverridden({ previous, next: { ...previous, title } }, { title: 'Виделки' }),
    ).toEqual({ next: previous, sourceValues: {} });
  });

  it('leaves the update alone when the column does not hold our text', () => {
    const next = { ...previous, title: 'Вилки' };

    expect(divertOverridden({ previous, next }, { title: 'Ножі' })).toEqual({
      next,
      sourceValues: {},
    });
  });

  it('does not change what it was given', () => {
    const next = { ...previous, title: 'Вилки' };

    divertOverridden({ previous, next }, { title: 'Виделки' });

    expect(next.title).toBe('Вилки');
  });
});
