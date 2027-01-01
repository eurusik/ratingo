import { StrictMode } from 'react';
import { render } from '@testing-library/react';
import { usePathname } from 'next/navigation';
import {
  RouteCommitSignal,
  arriveOnNextRouteCommit,
  hasPreviousRoute,
  previousRoutePath,
  replaceCurrentVisit,
} from './route-commit';
import { rememberWindowScroll, restoreRememberedScroll } from './scroll-memory';

jest.mock('next/navigation', () => ({ usePathname: jest.fn() }));

describe('RouteCommitSignal', () => {
  it('counts a page opened directly as having nothing to go back to, even in strict mode', () => {
    jest.mocked(usePathname).mockReturnValue('/people/1-judy');

    render(
      <StrictMode>
        <RouteCommitSignal />
      </StrictMode>,
    );

    expect(hasPreviousRoute()).toBe(false);
  });

  it('still has nothing to go back to after the page opened directly gives way to its parent', () => {
    jest.mocked(usePathname).mockReturnValue('/people/1-judy');
    const { rerender } = render(<RouteCommitSignal />);

    replaceCurrentVisit('/browse?type=show');
    jest.mocked(usePathname).mockReturnValue('/browse');
    rerender(<RouteCommitSignal />);

    expect(hasPreviousRoute()).toBe(false);
  });

  it('puts a tab back at its scroll on the commit that shows it, and only once', () => {
    const scrollTo = jest.spyOn(window, 'scrollTo').mockImplementation(() => {});
    jest.mocked(usePathname).mockReturnValue('/browse');
    const { rerender } = render(<RouteCommitSignal />);

    arriveOnNextRouteCommit({ scrollY: 640, fadesIn: false });
    jest.mocked(usePathname).mockReturnValue('/my');
    rerender(<RouteCommitSignal />);
    jest.mocked(usePathname).mockReturnValue('/calendar');
    rerender(<RouteCommitSignal />);

    expect(scrollTo).toHaveBeenCalledTimes(1);
    expect(scrollTo).toHaveBeenCalledWith(0, 640);
    scrollTo.mockRestore();
  });

  it('fades a tab in only on platforms that expect it, and lets the fade go', () => {
    jest.useFakeTimers();
    jest.spyOn(window, 'scrollTo').mockImplementation(() => {});
    jest.mocked(usePathname).mockReturnValue('/browse');
    const { rerender } = render(<RouteCommitSignal />);

    arriveOnNextRouteCommit({ scrollY: 0, fadesIn: true });
    jest.mocked(usePathname).mockReturnValue('/my');
    rerender(<RouteCommitSignal />);

    expect(document.documentElement).toHaveAttribute('data-tab-arrival');
    jest.runAllTimers();
    expect(document.documentElement).not.toHaveAttribute('data-tab-arrival');
    jest.useRealTimers();
    jest.restoreAllMocks();
  });

  it('tells opening the same person again from going back to them', () => {
    const show = (path: string) => {
      window.history.replaceState(null, '', path);
      jest.mocked(usePathname).mockReturnValue(path);
      rerender(<RouteCommitSignal />);
    };
    const goBackTo = (path: string) => {
      window.history.replaceState(null, '', path);
      window.dispatchEvent(new PopStateEvent('popstate'));
      show(path);
    };
    jest.mocked(usePathname).mockReturnValue('/movies/dune');
    const { rerender } = render(<RouteCommitSignal />);
    const beforeTheChain = previousRoutePath();

    show('/people/1-judy');
    show('/movies/dune');
    show('/people/1-judy');
    expect(previousRoutePath()).toBe('/movies/dune');

    goBackTo('/movies/dune');
    expect(previousRoutePath()).toBe('/people/1-judy');
    goBackTo('/people/1-judy');
    goBackTo('/movies/dune');
    expect(previousRoutePath()).toBe(beforeTheChain);
  });

  it('brings each visit of the same page to its own scroll in browsers without the Navigation API', () => {
    const scrollTo = jest.spyOn(window, 'scrollTo').mockImplementation(() => {});
    const leaveAt = (y: number) => {
      Object.defineProperty(window, 'scrollY', { value: y, configurable: true });
      rememberWindowScroll();
    };
    const show = (path: string) => {
      window.history.replaceState(null, '', path);
      jest.mocked(usePathname).mockReturnValue(path);
      rerender(<RouteCommitSignal />);
    };
    const goBackTo = (path: string) => {
      window.history.replaceState(null, '', path);
      window.dispatchEvent(new PopStateEvent('popstate'));
      show(path);
    };
    window.history.replaceState(null, '', '/people/2-chris');
    jest.mocked(usePathname).mockReturnValue('/people/2-chris');
    const { rerender } = render(<RouteCommitSignal />);

    leaveAt(300);
    show('/movies/arrival');
    leaveAt(700);
    show('/people/2-chris');
    leaveAt(0);

    goBackTo('/movies/arrival');
    restoreRememberedScroll();
    expect(scrollTo).toHaveBeenLastCalledWith(0, 700);
    goBackTo('/people/2-chris');
    restoreRememberedScroll();
    expect(scrollTo).toHaveBeenLastCalledWith(0, 300);
    scrollTo.mockRestore();
  });

  describe('going forward to a page that is in the chain twice', () => {
    const scrollTo = jest.fn();
    const person = '/people/3-nora';
    const movie = '/movies/heat';
    let rerender: (ui: React.ReactElement) => void;

    const commit = (path: string) => {
      jest.mocked(usePathname).mockReturnValue(path);
      rerender(<RouteCommitSignal />);
    };
    const open = (path: string) => {
      window.history.pushState(null, '', path);
      commit(path);
    };
    const traverse = async (step: 1 | -1) => {
      const popped = new Promise((resolve) =>
        window.addEventListener('popstate', resolve, { once: true }),
      );
      window.history.go(step);
      await popped;
      restoreRememberedScroll();
      commit(window.location.pathname);
    };
    const scrollToPlace = (y: number) => {
      Object.defineProperty(window, 'scrollY', { value: y, configurable: true });
      rememberWindowScroll();
    };

    beforeEach(() => {
      scrollTo.mockClear();
      window.scrollTo = scrollTo;
      jest.mocked(usePathname).mockReturnValue('/');
      window.history.pushState(null, '', '/');
      ({ rerender } = render(<RouteCommitSignal />));
    });

    it('brings back the scroll of that visit, not of the first one', async () => {
      open(person);
      scrollToPlace(300);
      open(movie);
      open(person);
      scrollToPlace(710);

      await traverse(-1);
      await traverse(1);

      expect(scrollTo).toHaveBeenLastCalledWith(0, 710);
      expect(previousRoutePath()).toBe(movie);

      await traverse(-1);
      await traverse(-1);

      expect(scrollTo).toHaveBeenLastCalledWith(0, 300);
      expect(previousRoutePath()).toBe('/');
    });

    it('does not trust a visit number left in the history by an earlier load of the site', () => {
      open(person);
      const { visit } = window.history.state;
      open(movie);

      window.history.pushState({ visit: { ...visit, openedAt: visit.openedAt - 1 } }, '', person);
      commit(person);

      expect(previousRoutePath()).toBe(movie);
    });

    it('forgets the pages ahead once another page is opened', async () => {
      open(person);
      open(movie);
      await traverse(-1);
      open('/shows/dark');

      expect(previousRoutePath()).toBe(person);
      await traverse(-1);
      await traverse(1);
      expect(previousRoutePath()).toBe(person);
    });
  });
});
