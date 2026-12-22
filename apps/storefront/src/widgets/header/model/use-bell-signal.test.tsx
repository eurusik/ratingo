import { act, render } from '@testing-library/react';
import { takeArrival } from '@/entities/notification';
import { prefersReducedMotion } from '@/shared/lib';
import { useBellSignal } from './use-bell-signal';

jest.mock('@/entities/notification', () => {
  const { useSyncExternalStore } = jest.requireActual<typeof import('react')>('react');
  let isWaiting = false;
  const listeners = new Set<() => void>();
  const setWaiting = (next: boolean) => {
    isWaiting = next;
    listeners.forEach((listener) => listener());
  };
  return {
    announce: () => setWaiting(true),
    takeArrival: jest.fn(() => {
      const wasWaiting = isWaiting;
      setWaiting(false);
      return wasWaiting;
    }),
    useIsArrivalWaiting: () =>
      useSyncExternalStore(
        (listener) => {
          listeners.add(listener);
          return () => listeners.delete(listener);
        },
        () => isWaiting,
      ),
  };
});
jest.mock('@/shared/lib', () => ({ prefersReducedMotion: jest.fn(() => false) }));

const { announce } = jest.requireMock<{ announce: () => void }>('@/entities/notification');

const animate = jest.fn();
let bellPositions: Set<(isIntersecting: boolean) => void>;

class FakeIntersectionObserver {
  private readonly report: (isIntersecting: boolean) => void;

  constructor(callback: (entries: { isIntersecting: boolean }[]) => void) {
    this.report = (isIntersecting) => callback([{ isIntersecting }]);
  }

  observe() {
    bellPositions.add(this.report);
  }

  disconnect() {
    bellPositions.delete(this.report);
  }
}

function moveBell(isOnScreen: boolean) {
  act(() => bellPositions.forEach((report) => report(isOnScreen)));
}

function setTabVisible(isVisible: boolean) {
  jest.spyOn(document, 'visibilityState', 'get').mockReturnValue(isVisible ? 'visible' : 'hidden');
  act(() => {
    document.dispatchEvent(new Event('visibilitychange'));
  });
}

function movedParts(): string[] {
  return animate.mock.contexts.map((element: HTMLElement) => element.dataset.part ?? '');
}

function Bell({ unreadCount = 1 }: { unreadCount?: number }) {
  const { bell, counter } = useBellSignal(unreadCount);
  return (
    <>
      <span ref={bell} data-part="bell" />
      <span ref={counter} data-part="counter" />
    </>
  );
}

describe('useBellSignal', () => {
  beforeEach(() => {
    bellPositions = new Set();
    Object.assign(window, { IntersectionObserver: FakeIntersectionObserver });
    Object.assign(Element.prototype, { animate });
  });

  afterEach(() => {
    act(() => {
      takeArrival();
    });
    jest.restoreAllMocks();
    jest.mocked(prefersReducedMotion).mockReturnValue(false);
    jest.clearAllMocks();
    document.body.replaceChildren();
    document.documentElement.removeAttribute('data-nav-transition');
  });

  it('stays still when it appears without news', () => {
    render(<Bell />);

    expect(bellPositions.size).toBe(0);
    expect(animate).not.toHaveBeenCalled();
  });

  it('moves the bell and the counter once for news in sight', () => {
    render(<Bell />);
    act(announce);
    moveBell(true);
    moveBell(false);
    moveBell(true);

    expect(movedParts()).toEqual(['bell', 'counter']);
  });

  it('waits until the bell is scrolled into sight', () => {
    render(<Bell />);
    act(announce);
    moveBell(false);
    expect(animate).not.toHaveBeenCalled();

    moveBell(true);
    expect(movedParts()).toEqual(['bell', 'counter']);
  });

  it('plays on the next screen with a bell when the news came without one', () => {
    act(announce);
    const first = render(<Bell />);
    moveBell(true);
    first.unmount();
    render(<Bell />);
    moveBell(true);

    expect(movedParts()).toEqual(['bell', 'counter']);
  });

  it('moves one bell when two are mounted', () => {
    render(
      <>
        <Bell />
        <Bell />
      </>,
    );
    act(announce);
    moveBell(true);

    expect(movedParts()).toEqual(['bell', 'counter']);
  });

  it('waits for the tab to come back', () => {
    render(<Bell />);
    setTabVisible(false);
    act(announce);
    moveBell(true);
    expect(animate).not.toHaveBeenCalled();

    setTabVisible(true);
    expect(movedParts()).toEqual(['bell', 'counter']);
  });

  it('waits for an open dialog to close', async () => {
    render(<Bell />);
    const dialog = document.createElement('div');
    dialog.setAttribute('role', 'dialog');
    document.body.append(dialog);
    act(announce);
    moveBell(true);
    expect(animate).not.toHaveBeenCalled();

    await act(async () => dialog.remove());
    expect(movedParts()).toEqual(['bell', 'counter']);
  });

  it('waits for the page transition to end', async () => {
    render(<Bell />);
    document.documentElement.setAttribute('data-nav-transition', 'nav-back');
    act(announce);
    moveBell(true);
    expect(animate).not.toHaveBeenCalled();

    await act(async () => document.documentElement.removeAttribute('data-nav-transition'));
    expect(movedParts()).toEqual(['bell', 'counter']);
  });

  it('forgets the delayed motion when the center was opened meanwhile', () => {
    render(<Bell />);
    act(announce);
    moveBell(false);
    act(() => {
      takeArrival();
    });
    moveBell(true);

    expect(animate).not.toHaveBeenCalled();
  });

  it('only changes the number when motion is reduced', () => {
    jest.mocked(prefersReducedMotion).mockReturnValue(true);
    render(<Bell />);
    act(announce);
    moveBell(true);

    expect(takeArrival).toHaveBeenCalledTimes(1);
    expect(animate).not.toHaveBeenCalled();
  });
});
