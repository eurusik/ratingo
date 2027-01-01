import type { ReactNode } from 'react';
import { render, screen } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { useAuth } from '@ratingo/web-core/auth';
import { I18nProvider, getDictionary } from '@/shared/i18n';
import type { MovieDetailsView } from '../model/details-view';
import { RatingsPanel } from './ratings-panel';

jest.mock('@ratingo/web-core/auth', () => ({ useAuth: jest.fn() }));

beforeEach(() => {
  jest
    .mocked(useAuth)
    .mockReturnValue({ isAuthenticated: false, isLoading: false } as ReturnType<typeof useAuth>);
});

const movie: MovieDetailsView = {
  type: 'movie',
  mediaItemId: 'werwulf',
  slug: 'werwulf',
  title: 'Вервульф',
  genres: [],
  score: 4.8,
  verdict: 'bad',
  verdictMessageKey: 'trendingNow',
  externalRatings: [],
  community: { raters: [], ratingCount: 0 },
  credits: { cast: [], directors: [], writers: [], creators: [] },
  castCount: 0,
  trailers: [],
  stills: { total: 0, items: [] },
  isReleaseYearOnly: false,
};

function inUkrainian(ui: ReactNode) {
  return render(
    <QueryClientProvider client={new QueryClient()}>
      <I18nProvider locale="uk" dictionary={getDictionary('uk')}>
        {ui}
      </I18nProvider>
    </QueryClientProvider>,
  );
}

describe('RatingsPanel', () => {
  it('judges a released movie by its score', () => {
    inUkrainian(<RatingsPanel view={movie} locale="uk" />);

    expect(screen.getByText('Слабко')).toBeInTheDocument();
  });

  it('does not judge a movie that is not out yet', () => {
    const upcoming = {
      ...movie,
      upcoming: 'dated' as const,
      upcomingRelease: { date: '2026-12-25T00:00:00.000Z', kind: 'theatrical' as const },
    };
    inUkrainian(<RatingsPanel view={upcoming} locale="uk" />);

    expect(screen.queryByText('Слабко')).not.toBeInTheDocument();
    expect(
      screen.getByText('Фільм ще не вийшов. Оцінки зʼявляться після премʼєри.'),
    ).toBeInTheDocument();
  });

  it('does not judge a movie whose release date is not known yet', () => {
    inUkrainian(<RatingsPanel view={{ ...movie, upcoming: 'undated' }} locale="uk" />);

    expect(screen.queryByText('Слабко')).not.toBeInTheDocument();
    expect(
      screen.getByText('Фільм ще не вийшов. Оцінки зʼявляться після премʼєри.'),
    ).toBeInTheDocument();
  });

  it.each([
    [{ raters: [], ratingCount: 1 }, '1 оцінка'],
    [{ raters: [], ratingCount: 2, averageScore: 8 }, 'глядачі 8,0'],
  ])('shows an average only when there is one: %j', (community, text) => {
    inUkrainian(<RatingsPanel view={{ ...movie, community }} locale="uk" />);

    expect(screen.getByText(text)).toBeInTheDocument();
  });
});
