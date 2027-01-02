import { fireEvent, render, screen } from '@testing-library/react';
import { navigateBack } from '@/shared/lib';
import { ErrorStateLink } from './error-state';

const router = { back: jest.fn(), replace: jest.fn() };

jest.mock('next/navigation', () => ({ useRouter: () => router }));
jest.mock('@/shared/lib', () => ({
  ...jest.requireActual<typeof import('@/shared/lib')>('@/shared/lib'),
  navigateBack: jest.fn(() => Promise.resolve()),
}));

describe('ErrorStateLink', () => {
  it('slides back from the failed page to the page named on the button', () => {
    render(<ErrorStateLink href="/browse">Огляд</ErrorStateLink>);

    fireEvent.click(screen.getByRole('link', { name: 'Огляд' }));

    expect(navigateBack).toHaveBeenCalledWith(router, '/browse', { returnsOnlyToFallback: true });
  });
});
