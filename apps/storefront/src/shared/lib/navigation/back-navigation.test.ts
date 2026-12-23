import { NAV_BACK_TRANSITION, runNavigationTransition } from '@ratingo/ui/motion';
import { navigateBack } from './back-navigation';
import { hasPreviousRoute, previousRoutePath } from './route-commit';

jest.mock('@ratingo/ui/motion', () => ({
  NAV_BACK_TRANSITION: 'nav-back',
  markProgrammaticBack: jest.fn(),
  runNavigationTransition: jest.fn((_types: string[], navigate: () => void) => {
    navigate();
    return Promise.resolve();
  }),
}));

jest.mock('./route-commit', () => ({
  hasPreviousRoute: jest.fn(),
  previousRoutePath: jest.fn(),
  replaceCurrentVisit: jest.fn(),
  waitForRouteCommit: jest.fn(() => Promise.resolve()),
}));

function router() {
  return { back: jest.fn(), replace: jest.fn() };
}

describe('navigateBack', () => {
  afterEach(() => jest.clearAllMocks());

  it('goes back through history when the previous screen is the one it returns to', async () => {
    jest.mocked(previousRoutePath).mockReturnValue('/settings/import');
    const target = router();

    await navigateBack(target, '/settings/import', { returnsOnlyToFallback: true });

    expect(target.back).toHaveBeenCalledTimes(1);
    expect(target.replace).not.toHaveBeenCalled();
    expect(runNavigationTransition).toHaveBeenCalledWith(
      [NAV_BACK_TRANSITION],
      expect.any(Function),
      expect.any(Function),
    );
  });

  it('opens the screen it returns to with the back slide when history leads elsewhere', async () => {
    jest.mocked(previousRoutePath).mockReturnValue('/notifications');
    const target = router();

    await navigateBack(target, '/settings/import', { returnsOnlyToFallback: true });

    expect(target.replace).toHaveBeenCalledWith('/settings/import');
    expect(target.back).not.toHaveBeenCalled();
    expect(runNavigationTransition).toHaveBeenCalledWith(
      [NAV_BACK_TRANSITION],
      expect.any(Function),
      expect.any(Function),
    );
  });

  it('opens the fallback with the back slide when the page was opened directly', async () => {
    jest.mocked(hasPreviousRoute).mockReturnValue(false);
    const target = router();

    await navigateBack(target, '/my');

    expect(target.replace).toHaveBeenCalledWith('/my');
  });
});
