import type { ReactNode } from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { usePathname } from 'next/navigation';
import { RouteCommitSignal, hasPreviousRoute } from '@/shared/lib';
import { InPlaceLink } from './in-place-link';

jest.mock('next/navigation', () => ({
  ...jest.requireActual('next/navigation'),
  usePathname: jest.fn(),
}));
jest.mock('next/link', () => ({
  __esModule: true,
  default: ({ replace, children, ...props }: { replace?: boolean; children?: ReactNode }) => (
    <a data-replace={replace} {...props}>
      {children}
    </a>
  ),
}));

function Page() {
  return (
    <>
      <RouteCommitSignal />
      <InPlaceLink replace href="/movies/dune/cast">
        Актори
      </InPlaceLink>
      <InPlaceLink replace href="/movies/dune/crew">
        Команда
      </InPlaceLink>
      <InPlaceLink href="/browse">Огляд</InPlaceLink>
    </>
  );
}

function openPageAt(path: string) {
  jest.mocked(usePathname).mockReturnValue(path);
  const { rerender } = render(<Page />);
  return (name: string, target: string) => {
    fireEvent.click(screen.getByText(name));
    jest.mocked(usePathname).mockReturnValue(target);
    rerender(<Page />);
  };
}

describe('InPlaceLink', () => {
  it('leaves nothing to go back to after switching tabs of a page opened directly', () => {
    const tap = openPageAt('/movies/dune/cast');

    tap('Команда', '/movies/dune/crew');
    tap('Актори', '/movies/dune/cast');

    expect(hasPreviousRoute()).toBe(false);
  });

  it('counts a link that adds a page to history', () => {
    const tap = openPageAt('/movies/dune/cast');

    tap('Огляд', '/browse');

    expect(hasPreviousRoute()).toBe(true);
  });
});
