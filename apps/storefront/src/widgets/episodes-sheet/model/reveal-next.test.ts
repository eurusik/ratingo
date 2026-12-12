import {
  centeredTop,
  episodeIndexIn,
  farJumpStart,
  nextRevealTop,
  pinnedTop,
  jumpDirection,
  rowPlacement,
  type RevealGeometry,
} from './reveal-next';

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

describe('centeredTop', () => {
  it('puts the row in the middle of the list', () => {
    expect(centeredTop(5000, 80, 700, 20000)).toBe(4690);
  });

  it('stays at the top for the first rows', () => {
    expect(centeredTop(100, 80, 700, 20000)).toBe(0);
  });

  it('stops at the end of the list', () => {
    expect(centeredTop(19900, 80, 700, 19500)).toBe(19500);
  });
});

describe('farJumpStart', () => {
  it('lets a near jump glide all the way', () => {
    expect(farJumpStart(0, 1400, 700)).toBeUndefined();
  });

  it('lands one screen before a far row below', () => {
    expect(farJumpStart(0, 50000, 700)).toBe(49300);
  });

  it('lands one screen after a far row above', () => {
    expect(farJumpStart(50000, 1000, 700)).toBe(1700);
  });
});

describe('episodeIndexIn', () => {
  const season = {
    number: 2,
    episodes: [1, 2, 4].map((number) => ({ seasonNumber: 2, number })),
  };

  it('finds the row of an episode in the shown season', () => {
    expect(episodeIndexIn(season, { seasonNumber: 2, number: 4 })).toBe(2);
  });

  it('ignores an episode from another season', () => {
    expect(episodeIndexIn(season, { seasonNumber: 1, number: 4 })).toBeUndefined();
  });

  it('ignores an episode the season does not list', () => {
    expect(episodeIndexIn(season, { seasonNumber: 2, number: 3 })).toBeUndefined();
  });
});

describe('rowPlacement', () => {
  const view = { viewportHeight: 700, headerHeight: 140, bottomInset: 100, rowHeight: 60 };

  it('says nothing while any part of the row shows', () => {
    expect(rowPlacement({ ...view, rowTop: 100 })).toBeUndefined();
    expect(rowPlacement({ ...view, rowTop: 590 })).toBeUndefined();
  });

  it('points up once the row is fully behind the header', () => {
    expect(rowPlacement({ ...view, rowTop: 80 })).toBe('above');
  });

  it('points down once the row is fully behind the footer', () => {
    expect(rowPlacement({ ...view, rowTop: 600 })).toBe('below');
  });
});

describe('jumpDirection', () => {
  const next = { seasonNumber: 2, number: 48 };

  it('stays hidden with nothing left to watch', () => {
    expect(jumpDirection(undefined, 2, 'below')).toBeUndefined();
  });

  it('stays hidden while the next episode shows', () => {
    expect(jumpDirection(next, 2, undefined)).toBeUndefined();
  });

  it('points along the list in the same season', () => {
    expect(jumpDirection(next, 2, 'above')).toBe('up');
    expect(jumpDirection(next, 2, 'below')).toBe('down');
  });

  it('points towards the season of the next episode', () => {
    expect(jumpDirection(next, 1, undefined)).toBe('forward');
    expect(jumpDirection(next, 3, 'above')).toBe('back');
  });
});

describe('pinnedTop', () => {
  it('keeps the row at the same spot on screen', () => {
    expect(pinnedTop(12900, 420, 100000)).toBe(12480);
  });

  it('stays within the list', () => {
    expect(pinnedTop(100, 420, 100000)).toBe(0);
    expect(pinnedTop(100500, 100, 100000)).toBe(100000);
  });
});
