import { runNavigationTransition } from '@ratingo/ui/motion';

interface StartedTransition {
  types: string[];
  showNextScreen: () => Promise<void>;
  finish: () => Promise<void>;
}

const started: StartedTransition[] = [];

function startViewTransition({ types, update }: { types: string[]; update: () => Promise<void> }) {
  let markReady = () => {};
  let markFinished = () => {};
  const ready = new Promise<void>((resolve) => {
    markReady = resolve;
  });
  const finished = new Promise<void>((resolve) => {
    markFinished = resolve;
  });
  started.push({
    types,
    showNextScreen: async () => {
      await update();
      markReady();
      await ready;
    },
    finish: async () => {
      markFinished();
      await finished;
    },
  });
  return { ready, finished };
}

const flush = () => new Promise((resolve) => setTimeout(resolve));
const arrived = () => Promise.resolve();

describe('runNavigationTransition', () => {
  beforeEach(() => {
    started.length = 0;
    Object.defineProperty(document, 'startViewTransition', {
      value: startViewTransition,
      configurable: true,
    });
    window.matchMedia = jest.fn().mockReturnValue({ matches: false });
    document.documentElement.getAnimations = () => [];
  });

  afterEach(async () => {
    await Promise.all(started.map((transition) => transition.finish()));
    await flush();
  });

  it('animates the second step back when it is tapped while the first one still slides', async () => {
    const goFurtherBack = jest.fn();
    void runNavigationTransition(['nav-back'], jest.fn(), arrived);
    await started[0].showNextScreen();
    await flush();

    void runNavigationTransition(['nav-back'], goFurtherBack, arrived);
    await started[0].finish();
    await flush();

    expect(started).toHaveLength(2);
    expect(goFurtherBack).not.toHaveBeenCalled();
    expect(document.documentElement).toHaveAttribute('data-nav-transition', 'nav-back');

    await started[1].showNextScreen();
    expect(goFurtherBack).toHaveBeenCalledTimes(1);
  });

  it('goes at once when the first screen has not arrived yet', () => {
    const goFurtherBack = jest.fn();
    void runNavigationTransition(['nav-back'], jest.fn(), arrived);

    void runNavigationTransition(['nav-back'], goFurtherBack, arrived);

    expect(started).toHaveLength(1);
    expect(goFurtherBack).toHaveBeenCalledTimes(1);
  });
});
