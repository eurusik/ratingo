import { creditCodeOf } from './credit-code.utils';

describe('creditCodeOf', () => {
  it.each([
    ['Director', 'director'],
    ['Director of Photography', 'director_of_photography'],
    ['Original Music Composer', 'original_music_composer'],
    ['Costume & Make-Up', 'costume_and_make_up'],
    ['  Visual Effects ', 'visual_effects'],
    ['ADR & Dubbing', 'adr_and_dubbing'],
    ['', ''],
  ])('turns %p into %p', (label, code) => {
    expect(creditCodeOf(label)).toBe(code);
  });
});
