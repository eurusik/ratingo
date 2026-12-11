import { StrictMode } from 'react';
import { render } from '@testing-library/react';
import { usePathname } from 'next/navigation';
import { RouteCommitSignal, hasPreviousRoute } from './route-commit';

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
});
