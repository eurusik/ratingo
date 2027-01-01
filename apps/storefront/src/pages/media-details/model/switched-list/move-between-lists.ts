export type ListSwitch = 'hide' | 'show';

export interface SwitchedLists<Item> {
  shown: Item[];
  hidden: Item[];
}

type IsSwitched<Item> = (item: Item) => boolean;

function without<Item>(items: readonly Item[], isSwitched: IsSwitched<Item>): Item[] {
  return items.filter((item) => !isSwitched(item));
}

function restored<Item>(
  now: readonly Item[],
  before: readonly Item[],
  isSwitched: IsSwitched<Item>,
): Item[] {
  const others = without(now, isSwitched);
  const place = before.findIndex(isSwitched);
  return place === -1 ? others : [...others.slice(0, place), before[place], ...others.slice(place)];
}

export function moveBetweenLists<Item>(
  { shown, hidden }: SwitchedLists<Item>,
  isSwitched: IsSwitched<Item>,
  action: ListSwitch,
): SwitchedLists<Item> {
  const moved = [...shown, ...hidden].filter(isSwitched).slice(0, 1);
  const others = { shown: without(shown, isSwitched), hidden: without(hidden, isSwitched) };
  return action === 'hide'
    ? { ...others, hidden: [...others.hidden, ...moved] }
    : { ...others, shown: [...others.shown, ...moved] };
}

export function putBackInLists<Item>(
  lists: SwitchedLists<Item>,
  before: SwitchedLists<Item>,
  isSwitched: IsSwitched<Item>,
): SwitchedLists<Item> {
  return {
    shown: restored(lists.shown, before.shown, isSwitched),
    hidden: restored(lists.hidden, before.hidden, isSwitched),
  };
}
