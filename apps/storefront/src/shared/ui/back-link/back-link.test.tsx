import { fireEvent, render, screen } from '@testing-library/react';
import { navigateBack } from '@/shared/lib';
import { BackLink } from './back-link';

const mockRouter = { back: jest.fn(), replace: jest.fn() };
jest.mock('next/navigation', () => ({ useRouter: () => mockRouter }));
jest.mock('@/shared/lib', () => ({
  ...jest.requireActual<typeof import('@/shared/lib')>('@/shared/lib'),
  navigateBack: jest.fn(() => Promise.resolve()),
}));

function tapLinkTo(href: string) {
  render(<BackLink fallbackHref={href}>Назад</BackLink>);
  fireEvent.click(screen.getByRole('link', { name: 'Назад' }));
}

describe('BackLink', () => {
  beforeEach(() => jest.clearAllMocks());

  it('slides back to another page', () => {
    tapLinkTo('/browse');

    expect(navigateBack).toHaveBeenCalledTimes(1);
  });

  it('opens the page again at once when it already is the one on the screen', () => {
    tapLinkTo(window.location.pathname);

    expect(navigateBack).not.toHaveBeenCalled();
  });
});
