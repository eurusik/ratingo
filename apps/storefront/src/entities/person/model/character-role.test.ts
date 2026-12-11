import { characterRole, characterRoles } from './character-role';

describe('characterRole', () => {
  it('keeps a plain role as it is', () => {
    expect(characterRole('Judy Hopps')).toEqual({ role: 'Judy Hopps', moreCount: 0 });
  });

  it('drops notes in brackets', () => {
    expect(characterRole('Judy Hopps (voice)')).toEqual({ role: 'Judy Hopps', moreCount: 0 });
    expect(characterRole('Himself (archive footage) (uncredited)')).toEqual({
      role: 'Himself',
      moreCount: 0,
    });
    expect(characterRole('Gary (voice')).toEqual({ role: 'Gary', moreCount: 0 });
  });

  it('shows the first of several roles and counts the rest', () => {
    expect(characterRole('Duke (voice) / Bellwether / Extra Voices (voice)')).toEqual({
      role: 'Duke',
      moreCount: 2,
    });
  });

  it('counts a repeated role once', () => {
    expect(characterRole('Nick (voice) / Nick (archive sound)')).toEqual({
      role: 'Nick',
      moreCount: 0,
    });
  });

  it('keeps a slash inside a name', () => {
    expect(characterRole('AC/DC Fan')).toEqual({ role: 'AC/DC Fan', moreCount: 0 });
  });

  it('has no role when nothing but notes is left', () => {
    expect(characterRole('(voice)')).toBeUndefined();
    expect(characterRole('  ')).toBeUndefined();
    expect(characterRole(undefined)).toBeUndefined();
  });

  it('lists every role once, without notes, for search', () => {
    expect(characterRoles('Duke (voice) / Bellwether / Duke (archive sound)')).toEqual([
      'Duke',
      'Bellwether',
    ]);
  });
});
