import { render } from '@testing-library/react';
import { runNavigationTransition } from '@ratingo/ui/motion';
import { BrowserTraversalTransition } from './browser-traversal-transition';
import { rememberPushedEntry } from './pushed-entries';

let startTransition = () => {};

jest.mock('@ratingo/ui/motion', () => ({
  NAV_BACK_TRANSITION: 'nav-back',
  NAV_FORWARD_TRANSITION: 'nav-forward',
  browserMayHaveAnimated: (event: PopStateEvent) =>
    (event as { hasUAVisualTransition?: boolean }).hasUAVisualTransition !== false,
  isProgrammaticBackPending: jest.fn(() => false),
  reportNavigationStep: jest.fn(),
  runNavigationTransition: jest.fn((_types: string[], navigate: () => void) => {
    startTransition = navigate;
    return Promise.resolve();
  }),
}));

interface TraversalOptions {
  from: { path: string; index: number };
  to: { path: string; index: number };
  isShownByBrowser?: boolean;
  isShownOnPop?: boolean;
}

const intercept = jest.fn();
const router = jest.fn();
const navigation = Object.assign(new EventTarget(), {
  currentEntry: { key: 'home', index: 0 },
});

function stand(at: { path: string; index: number }): void {
  navigation.currentEntry = { key: at.path, index: at.index };
  window.history.replaceState({ at: at.path }, '', at.path);
}

function traverse({
  from,
  to,
  isShownByBrowser = false,
  isShownOnPop = isShownByBrowser,
}: TraversalOptions): void {
  stand(from);
  navigation.dispatchEvent(
    Object.assign(new Event('navigate'), {
      navigationType: 'traverse',
      canIntercept: true,
      hasUAVisualTransition: isShownByBrowser,
      destination: {
        key: to.path,
        index: to.index,
        url: new URL(to.path, window.location.origin).href,
      },
      intercept,
    }),
  );
  stand(to);
  window.dispatchEvent(
    Object.assign(new PopStateEvent('popstate', { state: { at: to.path } }), {
      hasUAVisualTransition: isShownOnPop,
    }),
  );
}

const film = { path: '/movies/dune', index: 1 };
const person = { path: '/people/1-judy', index: 2 };

describe('BrowserTraversalTransition', () => {
  beforeAll(() => {
    Object.defineProperty(window, 'navigation', { value: navigation, configurable: true });
  });

  beforeEach(() => {
    jest.clearAllMocks();
    render(<BrowserTraversalTransition />);
    window.addEventListener('popstate', router);
    stand(person);
    rememberPushedEntry();
  });

  afterEach(() => window.removeEventListener('popstate', router));
  afterAll(() => Reflect.deleteProperty(window, 'navigation'));

  it('slides back when the browser has not moved the screen itself', () => {
    traverse({ from: person, to: film });

    expect(runNavigationTransition).toHaveBeenCalledWith(
      ['nav-back'],
      expect.any(Function),
      expect.any(Function),
    );
    expect(router).not.toHaveBeenCalled();

    startTransition();
    expect(router).toHaveBeenCalledTimes(1);
    expect(router.mock.calls[0][0].state).toEqual({ at: film.path });
  });

  it('slides forward when the browser goes forward to a pushed screen', () => {
    traverse({ from: film, to: person });

    expect(runNavigationTransition).toHaveBeenCalledWith(
      ['nav-forward'],
      expect.any(Function),
      expect.any(Function),
    );
  });

  it('leaves a swipe already shown by the browser alone', () => {
    traverse({ from: person, to: film, isShownByBrowser: true });

    expect(runNavigationTransition).not.toHaveBeenCalled();
    expect(intercept).not.toHaveBeenCalled();
    expect(router).toHaveBeenCalledTimes(1);
  });

  it('leaves the swipe alone when only the later event tells that the browser has shown it', () => {
    traverse({ from: person, to: film, isShownOnPop: true });

    expect(runNavigationTransition).not.toHaveBeenCalled();
    expect(router).toHaveBeenCalledTimes(1);
  });

  it('returns in place from a screen that was opened in place', () => {
    traverse({ from: { path: '/calendar', index: 2 }, to: { path: '/browse', index: 1 } });

    expect(runNavigationTransition).not.toHaveBeenCalled();
    expect(router).toHaveBeenCalledTimes(1);
  });

  it('does not touch steps within one page', () => {
    traverse({ from: person, to: { path: `${person.path}?group=crew`, index: 1 } });

    expect(runNavigationTransition).not.toHaveBeenCalled();
    expect(router).toHaveBeenCalledTimes(1);
  });

  it('opens only the last screen when back is pressed twice before the first one shows', () => {
    const home = { path: '/', index: 0 };
    traverse({ from: person, to: film });
    traverse({ from: film, to: home });

    startTransition();

    expect(runNavigationTransition).toHaveBeenCalledTimes(1);
    expect(router).toHaveBeenCalledTimes(1);
    expect(router.mock.calls[0][0].state).toEqual({ at: home.path });
  });
});
