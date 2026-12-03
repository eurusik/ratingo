type SwipeHint = typeof import('./swipe-hint');

function freshHint(): SwipeHint {
  let hint: SwipeHint | undefined;
  jest.isolateModules(() => {
    hint = jest.requireActual<SwipeHint>('./swipe-hint');
  });
  if (!hint) throw new Error('swipe-hint did not load');
  return hint;
}

describe('swipe hint', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  it('plays at most once per page load', () => {
    const hint = freshHint();

    expect(hint.claimSwipeHint()).toBe(true);
    expect(hint.isSwipeHintDue()).toBe(false);
    expect(hint.claimSwipeHint()).toBe(false);
  });

  it('stops after three page loads', () => {
    const plays = Array.from({ length: 5 }, () => freshHint().claimSwipeHint());

    expect(plays).toEqual([true, true, true, false, false]);
  });

  it('never plays again once the reader has swiped a row open', () => {
    freshHint().rememberSwipeLearned();

    expect(freshHint().claimSwipeHint()).toBe(false);
  });

  it('stays quiet when storage is unavailable', () => {
    jest.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('denied');
    });

    expect(freshHint().claimSwipeHint()).toBe(false);
    jest.restoreAllMocks();
  });

  describe('playSwipeHintWhenSeen', () => {
    const observed: { row: Element; notify: (isVisible: boolean) => void }[] = [];

    beforeEach(() => {
      jest.useFakeTimers();
      observed.length = 0;
      jest.spyOn(window, 'matchMedia').mockReturnValue({ matches: true } as MediaQueryList);
      window.IntersectionObserver = jest.fn((callback: IntersectionObserverCallback) => ({
        observe: (row: Element) =>
          observed.push({
            row,
            notify: (isIntersecting) =>
              callback(
                [{ isIntersecting } as IntersectionObserverEntry],
                {} as IntersectionObserver,
              ),
          }),
        disconnect: jest.fn(),
      })) as unknown as typeof IntersectionObserver;
    });

    afterEach(() => {
      jest.useRealTimers();
      jest.restoreAllMocks();
    });

    function rowAt(top: number) {
      const row = document.createElement('div');
      jest.spyOn(row, 'getBoundingClientRect').mockReturnValue({ top } as DOMRect);
      return { row, reveal: { canPeek: () => true, peek: jest.fn() } };
    }

    it('peeks the topmost visible row once the list settles', () => {
      const hint = freshHint();
      const lower = rowAt(400);
      const upper = rowAt(120);
      hint.playSwipeHintWhenSeen(lower.row, lower.reveal);
      hint.playSwipeHintWhenSeen(upper.row, upper.reveal);

      observed.forEach(({ notify }) => notify(true));
      jest.runAllTimers();

      expect(upper.reveal.peek).toHaveBeenCalledTimes(1);
      expect(lower.reveal.peek).not.toHaveBeenCalled();
    });

    it('skips devices without touch', () => {
      jest.spyOn(window, 'matchMedia').mockReturnValue({ matches: false } as MediaQueryList);
      const hint = freshHint();
      const only = rowAt(120);

      hint.playSwipeHintWhenSeen(only.row, only.reveal);

      expect(observed).toHaveLength(0);
    });
  });
});
