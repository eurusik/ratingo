import { fireEvent, render, screen } from '@testing-library/react';
import { nameArtOfLink, navigateForward } from '@/shared/lib';
import { ForwardLink } from './forward-link';

const push = jest.fn();

jest.mock('next/navigation', () => ({ useRouter: () => ({ push, replace: jest.fn() }) }));
jest.mock('@/shared/lib', () => ({
  ...jest.requireActual('@/shared/lib'),
  nameArtOfLink: jest.fn(() => null),
  navigateForward: jest.fn((go: () => void) => go()),
}));

describe('ForwardLink', () => {
  it('hands the arriving title to the shared art and keeps it off the anchor', () => {
    render(
      <ForwardLink href="/shows/squid-game" arrivingTitle="Гра в кальмара">
        Гра в кальмара
      </ForwardLink>,
    );
    const link = screen.getByRole('link', { name: 'Гра в кальмара' });

    fireEvent.click(link);

    expect(jest.mocked(nameArtOfLink)).toHaveBeenCalledWith(link, 'Гра в кальмара');
    expect(jest.mocked(navigateForward)).toHaveBeenCalledTimes(1);
    expect(push).toHaveBeenCalledWith('/shows/squid-game', { scroll: undefined });
    expect(link.getAttributeNames()).toEqual(['href']);
  });
});
