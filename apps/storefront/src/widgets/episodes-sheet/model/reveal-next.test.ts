import { nextRevealTop, revealTarget, type RevealGeometry } from './reveal-next';

const GEOMETRY: RevealGeometry = {
  scrollTop: 0,
  maxScrollTop: 20000,
  viewportHeight: 700,
  headerHeight: 140,
  bottomInset: 100,
  rowTop: 6000,
  rowHeight: 60,
};

describe('nextRevealTop', () => {
  it('puts a far row a third of the way below the header', () => {
    expect(nextRevealTop(GEOMETRY)).toBe(5722);
  });

  it('leaves the list alone when the row is already in view', () => {
    expect(nextRevealTop({ ...GEOMETRY, rowTop: 300 })).toBeUndefined();
  });

  it('moves a row hidden behind the footer', () => {
    expect(nextRevealTop({ ...GEOMETRY, rowTop: 580 })).toBe(302);
  });

  it('moves a row hidden behind the sticky header', () => {
    expect(nextRevealTop({ ...GEOMETRY, scrollTop: 3000, rowTop: 100 })).toBe(2822);
  });

  it('stops at the end of the list', () => {
    expect(nextRevealTop({ ...GEOMETRY, maxScrollTop: 4000 })).toBe(4000);
  });

  it('does nothing when the list cannot move', () => {
    expect(nextRevealTop({ ...GEOMETRY, maxScrollTop: 0 })).toBeUndefined();
  });
});

describe('revealTarget', () => {
  const next = { seasonNumber: 1, number: 148 };

  it('targets the next episode in the shown season', () => {
    expect(revealTarget(next, 1, false)).toBe(next);
  });

  it('waits while progress is still loading', () => {
    expect(revealTarget(next, 1, true)).toBeUndefined();
  });

  it('skips a next episode from another season', () => {
    expect(revealTarget(next, 2, false)).toBeUndefined();
  });

  it('has nothing to reveal without a next episode', () => {
    expect(revealTarget(undefined, 1, false)).toBeUndefined();
  });
});
