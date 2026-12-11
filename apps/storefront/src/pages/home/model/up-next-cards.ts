import type { UpNextItem } from '@/shared/api';

export type MarkOutcome = 'next' | 'caughtUp' | 'seasonDone' | 'seasonDoneRate';

interface Held {
  item: UpNextItem;
  index: number;
}

type CardState =
  | (Held & { phase: 'locked'; outcome: MarkOutcome; isTimeUp: boolean; canReveal: boolean })
  | (Held & { phase: 'rating'; outcome: MarkOutcome })
  | (Held & { phase: 'leaving'; outcome?: MarkOutcome })
  | (Held & { phase: 'failed' })
  | { phase: 'gone'; episodeId: string }
  | { phase: 'returning' };

export type CardStates = Readonly<Record<string, CardState>>;

export type CardAction =
  | { type: 'lock'; item: UpNextItem; index: number }
  | { type: 'revealTime'; mediaItemId: string }
  | { type: 'lockTimeUp'; mediaItemId: string }
  | { type: 'release'; mediaItemId: string; served: readonly UpNextItem[] }
  | { type: 'collapse'; item: UpNextItem; index: number; outcome?: MarkOutcome }
  | { type: 'collapsed'; mediaItemId: string }
  | { type: 'fail'; mediaItemId: string }
  | { type: 'failShown'; mediaItemId: string }
  | { type: 'restore'; mediaItemId: string }
  | { type: 'returned'; mediaItemId: string };

type HeldState = Exclude<CardState, { phase: 'gone' } | { phase: 'returning' }>;

export interface ShownCard {
  item: UpNextItem;
  state?: HeldState;
  isReturning?: boolean;
}

export function idOf(item: UpNextItem): string {
  return item.mediaSummary.id;
}

export function outcomeOf(item: UpNextItem): MarkOutcome {
  const isLastAired = item.remainingAired <= 1;
  if (item.isSeasonFinale) return isLastAired ? 'seasonDoneRate' : 'seasonDone';
  return isLastAired ? 'caughtUp' : 'next';
}

function releasedState(
  state: Extract<CardState, { phase: 'locked' }>,
  served: readonly UpNextItem[],
): CardState | undefined {
  const isStillServed = served.some(
    (item) => idOf(item) === idOf(state.item) && item.episode.id === state.item.episode.id,
  );
  if (isStillServed) return undefined;
  const { item, index, outcome } = state;
  if (outcome === 'caughtUp') return { phase: 'leaving', item, index, outcome };
  if (outcome === 'seasonDoneRate') return { phase: 'rating', item, index, outcome };
  return undefined;
}

function withState(states: CardStates, id: string, state: CardState | undefined): CardStates {
  const { [id]: _replaced, ...others } = states;
  return state ? { ...others, [id]: state } : others;
}

export function cardStatesReducer(states: CardStates, action: CardAction): CardStates {
  switch (action.type) {
    case 'lock': {
      const { item, index } = action;
      return withState(states, idOf(item), {
        phase: 'locked',
        item,
        index,
        outcome: outcomeOf(item),
        isTimeUp: false,
        canReveal: false,
      });
    }
    case 'revealTime': {
      const state = states[action.mediaItemId];
      if (state?.phase !== 'locked') return states;
      return withState(states, action.mediaItemId, { ...state, canReveal: true });
    }
    case 'lockTimeUp': {
      const state = states[action.mediaItemId];
      if (state?.phase !== 'locked') return states;
      return withState(states, action.mediaItemId, { ...state, isTimeUp: true });
    }
    case 'release': {
      const state = states[action.mediaItemId];
      if (state?.phase !== 'locked') return states;
      return withState(states, action.mediaItemId, releasedState(state, action.served));
    }
    case 'collapse':
      return withState(states, idOf(action.item), {
        phase: 'leaving',
        item: action.item,
        index: action.index,
        outcome: action.outcome,
      });
    case 'collapsed': {
      const state = states[action.mediaItemId];
      if (state?.phase !== 'leaving') return states;
      return withState(states, action.mediaItemId, {
        phase: 'gone',
        episodeId: state.item.episode.id,
      });
    }
    case 'fail': {
      const state = states[action.mediaItemId];
      if (state?.phase !== 'locked') return states;
      const { item, index } = state;
      return withState(states, action.mediaItemId, { phase: 'failed', item, index });
    }
    case 'failShown':
      return states[action.mediaItemId]?.phase === 'failed'
        ? withState(states, action.mediaItemId, undefined)
        : states;
    case 'restore': {
      const phase = states[action.mediaItemId]?.phase;
      const wasCollapsed = phase === 'leaving' || phase === 'gone';
      return withState(
        states,
        action.mediaItemId,
        wasCollapsed ? { phase: 'returning' } : undefined,
      );
    }
    case 'returned':
      return states[action.mediaItemId]?.phase === 'returning'
        ? withState(states, action.mediaItemId, undefined)
        : states;
  }
}

function isHeld(state: CardState | undefined): state is HeldState {
  return state !== undefined && state.phase !== 'gone' && state.phase !== 'returning';
}

function revealsNext(state: HeldState, served: UpNextItem): boolean {
  return (
    state.phase === 'locked' &&
    state.outcome === 'next' &&
    state.canReveal &&
    served.episode.id !== state.item.episode.id
  );
}

function isHidden(item: UpNextItem, state: CardState | undefined): boolean {
  return state?.phase === 'gone' && state.episodeId === item.episode.id;
}

export function shownCards(served: readonly UpNextItem[], states: CardStates): ShownCard[] {
  const shown: ShownCard[] = [];
  for (const item of served) {
    const state = states[idOf(item)];
    if (isHidden(item, state)) continue;
    if (isHeld(state)) shown.push({ item: revealsNext(state, item) ? item : state.item, state });
    else shown.push(state?.phase === 'returning' ? { item, isReturning: true } : { item });
  }

  const servedIds = new Set(served.map(idOf));
  const heldElsewhere = Object.values(states)
    .filter(isHeld)
    .filter((state) => !servedIds.has(idOf(state.item)))
    .sort((first, second) => first.index - second.index);
  for (const state of heldElsewhere) {
    shown.splice(Math.min(state.index, shown.length), 0, { item: state.item, state });
  }
  return shown;
}

export function countNew(cards: readonly ShownCard[]): number {
  return cards.filter(({ item, state }) => item.isNew && state === undefined).length;
}
