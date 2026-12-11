import fc from 'fast-check';
import {
  cardStatesReducer,
  countNew,
  idOf,
  outcomeOf,
  shownCards,
  type CardAction,
  type CardStates,
} from './up-next-cards';
import { upNextItem } from './up-next-item.fixture';

function run(actions: CardAction[], states: CardStates = {}): CardStates {
  return actions.reduce(cardStatesReducer, states);
}

const severance = upNextItem({ id: 'severance', season: 2, episode: 3, remainingAired: 4 });
const severanceNext = upNextItem({ id: 'severance', season: 2, episode: 4, remainingAired: 3 });
const tulsa = upNextItem({ id: 'tulsa', season: 4, episode: 8, remainingAired: 1 });
const andor = upNextItem({ id: 'andor', remainingAired: 2 });

describe('outcomeOf', () => {
  it.each([
    [{ remainingAired: 3 }, 'next'],
    [{ remainingAired: 1 }, 'caughtUp'],
    [{ remainingAired: 5, isSeasonFinale: true }, 'seasonDone'],
    [{ remainingAired: 1, isSeasonFinale: true }, 'seasonDoneRate'],
  ] as const)('%j is %s', (shape, outcome) => {
    expect(outcomeOf(upNextItem({ id: 'x', ...shape }))).toBe(outcome);
  });
});

describe('cardStatesReducer', () => {
  it('keeps a locked card until both the lock time and the save are over', () => {
    const locked = run([{ type: 'lock', item: severance, index: 0 }]);
    expect(locked.severance).toMatchObject({ phase: 'locked', isTimeUp: false });

    const timeUp = run([{ type: 'lockTimeUp', mediaItemId: 'severance' }], locked);
    expect(timeUp.severance).toMatchObject({ phase: 'locked', isTimeUp: true });
  });

  it('lets the next episode take the card once released', () => {
    const states = run([
      { type: 'lock', item: severance, index: 0 },
      { type: 'release', mediaItemId: 'severance', served: [severanceNext] },
    ]);
    expect(states).toEqual({});
    expect(shownCards([severanceNext], states)).toEqual([{ item: severanceNext }]);
  });

  it('collapses a caught up card and hides it after the collapse', () => {
    const leaving = run([
      { type: 'lock', item: tulsa, index: 1 },
      { type: 'release', mediaItemId: 'tulsa', served: [andor] },
    ]);
    expect(leaving.tulsa).toMatchObject({ phase: 'leaving', outcome: 'caughtUp' });
    expect(shownCards([andor], leaving).map((card) => idOf(card.item))).toEqual(['andor', 'tulsa']);

    const gone = run([{ type: 'collapsed', mediaItemId: 'tulsa' }], leaving);
    expect(shownCards([andor, tulsa], gone).map((card) => idOf(card.item))).toEqual(['andor']);
  });

  it('asks for a rating when the season ended and nothing else aired', () => {
    const finale = upNextItem({ id: 'tulsa', remainingAired: 1, isSeasonFinale: true });
    const states = run([
      { type: 'lock', item: finale, index: 0 },
      { type: 'release', mediaItemId: 'tulsa', served: [] },
    ]);
    expect(states.tulsa).toMatchObject({ phase: 'rating', outcome: 'seasonDoneRate' });
    expect(shownCards([], states)).toEqual([{ item: finale, state: states.tulsa }]);
  });

  it('shows the next episode at 620 ms while the card stays locked', () => {
    const locked = run([{ type: 'lock', item: severance, index: 0 }]);
    expect(shownCards([severanceNext], locked)[0]!.item).toBe(severance);

    const revealed = run([{ type: 'revealTime', mediaItemId: 'severance' }], locked);
    const [card] = shownCards([severanceNext], revealed);
    expect(card!.item).toBe(severanceNext);
    expect(card!.state).toMatchObject({ phase: 'locked', item: severance });
    expect(shownCards([severance], revealed)[0]!.item).toBe(severance);
  });

  it('keeps the finished season on the card until the lock ends', () => {
    const finale = upNextItem({ id: 'fire', season: 1, episode: 24, isSeasonFinale: true });
    const nextSeason = upNextItem({ id: 'fire', season: 2, episode: 1 });
    const states = run([
      { type: 'lock', item: finale, index: 0 },
      { type: 'revealTime', mediaItemId: 'fire' },
    ]);
    expect(shownCards([nextSeason], states)[0]!.item).toBe(finale);
  });

  it('gives the episode back when the server still has it after the save', () => {
    const states = run([
      { type: 'lock', item: tulsa, index: 0 },
      { type: 'release', mediaItemId: 'tulsa', served: [tulsa] },
    ]);
    expect(states).toEqual({});
  });

  it('brings a collapsed card back on undo', () => {
    const states = run([
      { type: 'collapse', item: severance, index: 0 },
      { type: 'collapsed', mediaItemId: 'severance' },
      { type: 'restore', mediaItemId: 'severance' },
    ]);
    expect(shownCards([severance], states)).toEqual([{ item: severance, isReturning: true }]);
    expect(run([{ type: 'returned', mediaItemId: 'severance' }], states)).toEqual({});
  });

  it('ignores a release or collapse end for a card in another phase', () => {
    const idle: CardStates = {};
    expect(run([{ type: 'release', mediaItemId: 'x', served: [] }], idle)).toBe(idle);
    expect(run([{ type: 'collapsed', mediaItemId: 'x' }], idle)).toBe(idle);
    expect(run([{ type: 'lockTimeUp', mediaItemId: 'x' }], idle)).toBe(idle);
  });
});

describe('countNew', () => {
  it('counts new episodes on cards that are not being marked', () => {
    const fresh = upNextItem({ id: 'fresh', isNew: true });
    const marking = upNextItem({ id: 'marking', isNew: true });
    const states = run([{ type: 'lock', item: marking, index: 1 }]);
    expect(countNew(shownCards([fresh, marking, andor], states))).toBe(1);
  });
});

describe('shownCards', () => {
  const ids = fc.uniqueArray(fc.constantFrom('a', 'b', 'c', 'd', 'e', 'f'), { maxLength: 6 });
  const actionFor = (id: string, kind: number, index: number): CardAction => {
    const item = upNextItem({ id, remainingAired: (kind % 3) + 1 });
    if (kind === 0) return { type: 'lock', item, index };
    if (kind === 1) return { type: 'release', mediaItemId: id, served: [] };
    if (kind === 2) return { type: 'collapse', item, index };
    if (kind === 3) return { type: 'collapsed', mediaItemId: id };
    if (kind === 4) return { type: 'lockTimeUp', mediaItemId: id };
    if (kind === 5) return { type: 'revealTime', mediaItemId: id };
    return { type: 'restore', mediaItemId: id };
  };

  it('never shows a show twice, whatever happened to the cards', () => {
    fc.assert(
      fc.property(
        ids,
        fc.array(fc.tuple(fc.constantFrom('a', 'b', 'c', 'd', 'e', 'f'), fc.nat(6), fc.nat(8)), {
          maxLength: 20,
        }),
        (servedIds, steps) => {
          const served = servedIds.map((id) => upNextItem({ id }));
          const states = run(steps.map(([id, kind, index]) => actionFor(id, kind, index)));
          const shownIds = shownCards(served, states).map((card) => idOf(card.item));
          expect(new Set(shownIds).size).toBe(shownIds.length);
        },
      ),
    );
  });
});
