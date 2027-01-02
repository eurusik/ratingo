import type { ComponentProps } from 'react';
import { render, screen } from '@testing-library/react';
import type { MovieDetailsView, ShowDetailsView } from '../model/details-view';
import { FactsCard } from './facts-card';

jest.mock('next/navigation', () => ({ useRouter: () => ({ push: jest.fn() }) }));
jest.mock('next/link', () => ({
  __esModule: true,
  default: ({
    prefetch,
    children,
    ...props
  }: ComponentProps<'a'> & { prefetch?: boolean | null }) => (
    <a data-prefetch={String(prefetch)} {...props}>
      {children}
    </a>
  ),
}));

const VILLENEUVE = {
  id: 'tmdb:137427',
  name: 'Дені Вільнев',
  href: '/people/137427-denis-villeneuve',
};

const movie: MovieDetailsView = {
  type: 'movie',
  mediaItemId: 'dune-part-two',
  slug: 'dyuna-chastyna-druha',
  title: 'Дюна: Частина друга',
  genres: [],
  externalRatings: [],
  community: { raters: [], ratingCount: 0 },
  credits: {
    cast: [],
    directors: [VILLENEUVE],
    writers: [
      VILLENEUVE,
      { id: 'tmdb:79', name: 'Джон Спейгтс', href: '/people/79-jon-spaihts', rel: 'nofollow' },
      { id: 'imdb:nm1', name: 'Без сторінки' },
    ],
    creators: [],
  },
  castCount: 0,
  trailers: [],
  stills: { total: 0, items: [] },
  isReleaseYearOnly: false,
  status: 'Released',
  releaseDate: '2024-02-29',
};

const show: ShowDetailsView = {
  ...movie,
  type: 'show',
  showId: 'show-1',
  seasons: [],
  status: undefined,
  credits: {
    cast: [],
    directors: [VILLENEUVE],
    writers: [],
    creators: [{ id: 'tmdb:1', name: 'Ноа Гоулі', href: '/people/1-noah-hawley' }],
  },
};

function valueOf(label: string): HTMLElement {
  const value = screen.getByText(label).parentElement?.querySelector('dd');
  if (!value) throw new Error(`No value for ${label}`);
  return value;
}

describe('FactsCard', () => {
  it('lists the directing and writing people of a movie, one per line', () => {
    render(<FactsCard view={movie} locale="uk" />);

    expect(valueOf('Режисура')).toHaveTextContent('Дені Вільнев');
    expect([...valueOf('Сценарій').children].map((name) => name.textContent)).toEqual([
      'Дені Вільнев',
      'Джон Спейгтс',
      'Без сторінки',
    ]);
  });

  it('links people to their pages and keeps nofollow for stubs', () => {
    render(<FactsCard view={movie} locale="uk" />);

    const spaihts = screen.getByRole('link', { name: 'Джон Спейгтс' });
    expect(spaihts).toHaveAttribute('href', '/people/79-jon-spaihts');
    expect(spaihts).toHaveAttribute('rel', 'nofollow');
    expect(screen.getByText('Без сторінки').closest('a')).toBeNull();
  });

  it('puts the people after the status', () => {
    render(<FactsCard view={movie} locale="uk" />);

    const labels = [...document.querySelectorAll('dt')].map((term) => term.textContent);
    expect(labels).toEqual(['Статус', 'Режисура', 'Сценарій', 'Світова премʼєра']);
  });

  it('lists every known release day of a movie', () => {
    render(
      <FactsCard
        view={{
          ...movie,
          releaseDate: '2024-02-27',
          theatricalReleaseDate: '2024-02-29T00:00:00.000Z',
          digitalReleaseDate: '2024-04-16',
        }}
        locale="uk"
      />,
    );

    expect(valueOf('Світова премʼєра')).toHaveTextContent('27 лютого 2024 р.');
    expect(valueOf('У кіно')).toHaveTextContent('29 лютого 2024 р.');
    expect(valueOf('Онлайн')).toHaveTextContent('16 квітня 2024 р.');
  });

  it('names only the year when the day is not known', () => {
    render(
      <FactsCard
        view={{ ...movie, releaseDate: '1937-01-01', year: 1937, isReleaseYearOnly: true }}
        locale="uk"
      />,
    );

    expect(valueOf('Світова премʼєра')).toHaveTextContent(/^1937$/);
  });

  it('shows the creators of a show and not its directors', () => {
    render(<FactsCard view={show} locale="uk" />);

    expect(valueOf('Автори')).toHaveTextContent('Ноа Гоулі');
    expect(screen.queryByText('Режисура')).toBeNull();
  });

  it('leaves out a people row with nobody in it', () => {
    render(
      <FactsCard view={{ ...movie, credits: { ...movie.credits, writers: [] } }} locale="uk" />,
    );

    expect(screen.queryByText('Сценарій')).toBeNull();
  });
});
