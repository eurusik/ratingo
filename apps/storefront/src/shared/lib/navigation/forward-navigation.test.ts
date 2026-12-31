import { navigateForward } from './forward-navigation';
import { navigateToTab } from './tab-navigation';

jest.mock('@ratingo/ui/motion', () => ({
  NAV_FORWARD_TRANSITION: 'nav-forward',
  allowOwnMotion: jest.fn(),
  reportNavigationStep: jest.fn(),
  runNavigationTransition: jest.fn((_types: string[], navigate: () => void) => {
    navigate();
    return Promise.resolve();
  }),
}));

function openSheet(): HTMLElement {
  const sheet = document.createElement('div');
  sheet.className = 'sheet__overlay';
  document.body.append(sheet);
  return sheet;
}

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

describe('navigateForward', () => {
  afterEach(() => document.body.replaceChildren());

  it('opens the next screen at once when no sheet is open', () => {
    const navigate = jest.fn();
    void navigateForward(navigate);
    expect(navigate).toHaveBeenCalledTimes(1);
  });

  it('waits until a closing sheet has left the screen, so a swipe back does not show it', async () => {
    const sheet = openSheet();
    const navigate = jest.fn(() => expect(document.querySelector('.sheet__overlay')).toBeNull());
    const done = navigateForward(navigate);
    sheet.setAttribute('data-closed', '');

    await wait(120);
    expect(navigate).not.toHaveBeenCalled();
    sheet.remove();
    await done;
    expect(navigate).toHaveBeenCalledTimes(1);
  });

  it('ignores the second tap that falls through the closing sheet onto a tab', async () => {
    const sheet = openSheet();
    const openTab = jest.fn();
    const done = navigateForward(jest.fn());
    sheet.setAttribute('data-closed', '');

    navigateToTab('/calendar', openTab);
    expect(openTab).not.toHaveBeenCalled();

    sheet.remove();
    await done;
    navigateToTab('/calendar', openTab);
    expect(openTab).toHaveBeenCalledTimes(1);
  });

  it.each(['dropdown__popover', 'modal__backdrop', 'drawer__backdrop'])(
    'waits until the %s with the tapped link has closed, so it does not get stuck over the page',
    async (overlayClass) => {
      const overlay = document.createElement('div');
      overlay.className = overlayClass;
      document.body.append(overlay);
      const navigate = jest.fn(() => expect(document.querySelector(`.${overlayClass}`)).toBeNull());
      const done = navigateForward(navigate);
      overlay.setAttribute('data-exiting', 'true');

      await wait(120);
      expect(navigate).not.toHaveBeenCalled();
      overlay.remove();
      await done;
      expect(navigate).toHaveBeenCalledTimes(1);
    },
  );

  it('waits until the change made by the tap is painted, so a swipe back does not show the old look', async () => {
    let finishEffect = () => {};
    const tapEffect = new Promise<void>((resolve) => {
      finishEffect = resolve;
    });
    let paintedFrames = 0;
    const navigate = jest.fn(() => expect(paintedFrames).toBeGreaterThanOrEqual(1));
    const second = jest.fn();
    const done = navigateForward(navigate, { tapEffect });

    await wait(60);
    await navigateForward(second);
    expect(navigate).not.toHaveBeenCalled();
    finishEffect();
    await tapEffect;
    requestAnimationFrame(() => {
      paintedFrames += 1;
    });
    await done;
    expect(navigate).toHaveBeenCalledTimes(1);
    expect(second).not.toHaveBeenCalled();
  });

  it('opens the next screen even when the change made by the tap fails', async () => {
    const navigate = jest.fn();
    await navigateForward(navigate, { tapEffect: Promise.reject(new Error('offline')) });
    expect(navigate).toHaveBeenCalledTimes(1);
  });

  it('does not wait for a sheet that stays open', async () => {
    openSheet();
    const navigate = jest.fn();
    await navigateForward(navigate);
    expect(navigate).toHaveBeenCalledTimes(1);
  });

  it('goes on when a sheet never finishes closing', async () => {
    openSheet().setAttribute('data-closed', '');
    const navigate = jest.fn();
    await navigateForward(navigate);
    expect(navigate).toHaveBeenCalledTimes(1);
  });

  it('opens one screen when a second link is tapped while the sheet is closing', async () => {
    const sheet = openSheet();
    sheet.setAttribute('data-closed', '');
    const first = jest.fn();
    const second = jest.fn();
    const done = navigateForward(first);
    await navigateForward(second);
    sheet.remove();
    await done;
    await navigateForward(jest.fn());

    expect(first).toHaveBeenCalledTimes(1);
    expect(second).not.toHaveBeenCalled();
  });
});
