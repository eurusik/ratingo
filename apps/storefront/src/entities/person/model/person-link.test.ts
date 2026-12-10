import { personLinkRel } from './person-link';

describe('personLinkRel', () => {
  it('asks crawlers not to follow links to stub person pages', () => {
    expect(personLinkRel(true)).toBe('nofollow');
  });

  it('leaves links to filled person pages followable', () => {
    expect(personLinkRel(false)).toBeUndefined();
  });
});
