import { Suspense } from 'react';
import { act, render, screen } from '@testing-library/react';
import { runningNavigationAnimation } from '@ratingo/ui/motion';
import { AfterNavigationTransition } from './after-navigation-transition';

jest.mock('@ratingo/ui/motion', () => ({ runningNavigationAnimation: jest.fn() }));

const runningAnimation = jest.mocked(runningNavigationAnimation);

function startSlide() {
  const { promise, resolve } = Promise.withResolvers<void>();
  runningAnimation.mockReturnValue(promise);
  return async () => {
    runningAnimation.mockReturnValue(null);
    await act(async () => resolve());
  };
}

function page(text: string) {
  return (
    <Suspense fallback="skeleton">
      <AfterNavigationTransition>{text}</AfterNavigationTransition>
    </Suspense>
  );
}

beforeEach(() => runningAnimation.mockReturnValue(null));

describe('AfterNavigationTransition', () => {
  it('leaves the skeleton on the sliding screen until the slide ends', async () => {
    const finishSlide = startSlide();
    await act(async () => render(page('content')));
    expect(screen.getByText('skeleton')).toBeInTheDocument();

    await finishSlide();
    expect(screen.getByText('content')).toBeInTheDocument();
  });

  it('does not bring the skeleton back when shown content updates during the next slide', async () => {
    const { rerender } = render(page('content'));
    startSlide();
    await act(async () => rerender(page('updated')));

    expect(screen.getByText('updated')).toBeInTheDocument();
    expect(screen.queryByText('skeleton')).not.toBeInTheDocument();
  });
});
