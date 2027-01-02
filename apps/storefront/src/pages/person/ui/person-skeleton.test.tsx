import { render, screen } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { useAuth } from '@ratingo/web-core/auth';
import { peopleApi } from '@/shared/api';
import { PersonSkeleton } from './person-skeleton';

jest.mock('next/navigation', () => ({ usePathname: () => '/people/137427-denis-villeneuve' }));
jest.mock('@ratingo/web-core/auth', () => ({ useAuth: jest.fn() }));
jest.mock('@/shared/api', () => ({ peopleApi: { getProgress: jest.fn() } }));

function renderSkeleton(isAuthenticated = false) {
  jest
    .mocked(useAuth)
    .mockReturnValue({ isAuthenticated, isLoading: false } as ReturnType<typeof useAuth>);
  return render(
    <QueryClientProvider client={new QueryClient()}>
      <PersonSkeleton label="Завантаження…" />
    </QueryClientProvider>,
  );
}

describe('PersonSkeleton', () => {
  afterEach(() => jest.clearAllMocks());

  it('asks for the progress of a signed-in viewer before the page has arrived', () => {
    jest.mocked(peopleApi.getProgress).mockReturnValue(new Promise(() => {}));
    renderSkeleton(true);

    expect(peopleApi.getProgress).toHaveBeenCalledWith(137427);
  });

  it('asks nothing for a guest', () => {
    renderSkeleton();

    expect(peopleApi.getProgress).not.toHaveBeenCalled();
  });

  it('announces loading once and keeps the placeholders away from screen readers', () => {
    renderSkeleton();

    expect(screen.getByRole('status')).toHaveTextContent('Завантаження…');
    expect(screen.queryByRole('list')).not.toBeInTheDocument();
  });

  it('keeps room for the follow hint a guest sees under the button', () => {
    const { container } = renderSkeleton();
    const actions = container.querySelector('[class*="grid-area:actions"]');
    const followBlock = actions?.firstElementChild;

    expect(followBlock?.children).toHaveLength(2);
    expect(followBlock?.lastElementChild).toHaveClass('h-[1.5em]', 'text-[13px]');
  });
});
