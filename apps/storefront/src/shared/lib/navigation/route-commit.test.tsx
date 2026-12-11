import { StrictMode } from 'react';
import { render } from '@testing-library/react';
import { usePathname } from 'next/navigation';
import { RouteCommitSignal, hasPreviousRoute, arriveOnNextRouteCommit } from './route-commit';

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
});
