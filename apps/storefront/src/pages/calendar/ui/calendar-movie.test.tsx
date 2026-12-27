import { render, screen } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { useAuth } from '@ratingo/web-core/auth';
import type { CalendarMovie } from '@/shared/api';
import { I18nProvider, getDictionary } from '@/shared/i18n';
import { calendarMovie } from '../model/calendar-episode.fixture';
import { CalendarProvider } from './calendar-context';
import { CalendarMovieItem } from './calendar-movie';

jest.mock('next/navigation', () => ({ useRouter: () => ({ push: jest.fn() }) }));
jest.mock('@ratingo/web-core/auth', () => ({ useAuth: jest.fn() }));
jest.mock('@/shared/api', () => ({
  ...jest.requireActual('@/shared/api'),
  libraryApi: { getSaveStatuses: jest.fn().mockResolvedValue({}) },
}));

const NOW = Date.parse('2026-11-12T12:00:00.000Z');
const DUNE = calendarMovie({
  mediaItemId: 'dune',
  title: 'Дюна',
  releaseDate: '2026-11-13T00:00:00.000Z',
});
const AURORA = calendarMovie({
  mediaItemId: 'aurora',
  title: 'Аврора',
  releaseDate: '2026-11-11T00:00:00.000Z',
  isSavedForLater: true,
});

function renderRows(movies: readonly CalendarMovie[] = [DUNE, AURORA]) {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const calendar = {
    mode: 'everyone',
    viewer: 'signedIn',
    now: NOW,
    start: jest.fn(),
  } as unknown as Parameters<typeof CalendarProvider>[0]['value'];
  render(
    <QueryClientProvider client={queryClient}>
      <I18nProvider locale="uk" dictionary={getDictionary('uk')}>
        <CalendarProvider value={calendar}>
          <ul>
            {movies.map((movie) => (
              <CalendarMovieItem key={movie.mediaItemId} movie={movie} />
            ))}
          </ul>
        </CalendarProvider>
      </I18nProvider>
    </QueryClientProvider>,
  );
}

describe('CalendarMovieItem', () => {
  beforeEach(() => {
    jest.mocked(useAuth).mockReturnValue({
      user: { id: 'user-1' },
      isAuthenticated: true,
      isLoading: false,
    } as unknown as ReturnType<typeof useAuth>);
  });

  it('names the release kind and offers to save only a movie that is not out yet', () => {
    renderRows();

    const dune = screen.getByRole('link', { name: /Дюна/ });
    expect(dune).toHaveTextContent('Фільм · 2026');
    expect(dune).toHaveTextContent('В кіно');
    expect(screen.getByRole('button', { name: 'Хочу подивитись «Дюна»' })).toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: 'Хочу подивитись «Аврора»' }),
    ).not.toBeInTheDocument();
  });

  it('shows the movie poster, never the backdrop', () => {
    renderRows([
      calendarMovie({
        title: 'Кадр',
        backdrop: backdropImage('/backdrop.jpg'),
        poster: posterImage('/poster.jpg'),
      }),
    ]);

    expect(movieImage('Кадр')).toHaveAttribute('src', expect.stringContaining('/w342/poster.jpg'));
  });

  it('leaves the poster frame empty when there is no poster', () => {
    renderRows([calendarMovie({ title: 'Порожньо' })]);

    expect(movieImage('Порожньо')).toBeNull();
  });
});

function tmdbImage(
  path: string,
  [thumb, small, medium, large]: readonly [string, string, string, string],
) {
  const url = (size: string) => `https://image.tmdb.org/t/p/${size}${path}`;
  return {
    thumb: url(thumb),
    small: url(small),
    medium: url(medium),
    large: url(large),
    original: url('original'),
  };
}

const posterImage = (path: string) => tmdbImage(path, ['w154', 'w342', 'w500', 'w780']);
const backdropImage = (path: string) => tmdbImage(path, ['w300', 'w300', 'w780', 'w1280']);

function movieImage(title: string): HTMLElement | null {
  return screen.getByText(title).closest('a')?.querySelector('img') ?? null;
}
