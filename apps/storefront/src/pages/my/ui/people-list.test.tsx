import type { ReactNode } from 'react';
import { render, screen, within } from '@testing-library/react';
import type { FollowedPerson, FollowedUpcomingTitle } from '@/shared/api';
import { useFollowedPeopleCount } from '@/entities/person';
import { I18nProvider, getDictionary } from '@/shared/i18n';
import { useFollowedPeople, useFollowedUpcoming } from '../model/people-queries';
import { PeopleList } from './people-list';

jest.mock('next/navigation', () => ({ useRouter: () => ({ push: jest.fn() }) }));
jest.mock('@/features/save-to-library', () => ({
  SaveButton: ({ media }: { media: { title: string } }) => (
    <button type="button">Зберегти: {media.title}</button>
  ),
}));
jest.mock('@/entities/person', () => ({
  ...jest.requireActual<object>('@/entities/person'),
  useFollowedPeopleCount: jest.fn(() => 3),
}));
jest.mock('../model/people-queries', () => ({
  useFollowedPeople: jest.fn(),
  useFollowedUpcoming: jest.fn(),
}));

type PeopleQuery = ReturnType<typeof useFollowedPeople>;
type UpcomingQuery = ReturnType<typeof useFollowedUpcoming>;

const VILLENEUVE: FollowedPerson = {
  tmdbId: 137427,
  name: 'Дені Вільнев',
  slug: 'denis-villeneuve',
  profile: null,
  followedAt: '2026-12-01T10:00:00.000Z',
  notifyGroups: null,
  nextUpcoming: {
    mediaType: 'movie',
    tmdbId: 1170608,
    title: 'Дюна: Частина третя',
    poster: null,
    releaseDate: '2026-12-15',
    media: { id: 'media-dune-3', slug: 'dune-part-three' },
  },
  progress: { seen: 7, total: 25, inCatalog: 20 },
  mainGroup: null,
  mainGroupProgress: null,
};

const GERWIG: FollowedPerson = {
  ...VILLENEUVE,
  tmdbId: 45400,
  name: 'Ґрета Ґервіґ',
  slug: 'greta-gerwig',
  nextUpcoming: null,
  progress: { seen: 4, total: 6, inCatalog: 6 },
};

const DUNE: FollowedUpcomingTitle = {
  mediaType: 'movie',
  tmdbId: 1170608,
  title: 'Дюна: Частина третя',
  poster: null,
  releaseDate: '2026-12-15',
  media: { id: 'media-dune-3', slug: 'dune-part-three' },
  people: [
    {
      tmdbId: 137427,
      name: 'Дені Вільнев',
      slug: 'denis-villeneuve',
      profile: null,
      creditGroups: ['directing'],
      character: null,
    },
  ],
};

function Wrapper({ children }: { children: ReactNode }) {
  return (
    <I18nProvider locale="uk" dictionary={getDictionary('uk')}>
      {children}
    </I18nProvider>
  );
}

function givenPeople(query: Partial<PeopleQuery>) {
  jest.mocked(useFollowedPeople).mockReturnValue({
    isPending: false,
    isError: false,
    isFetching: false,
    refetch: jest.fn(),
    ...query,
  } as PeopleQuery);
}

function givenUpcoming(data: FollowedUpcomingTitle[] | undefined, isPending = false) {
  jest.mocked(useFollowedUpcoming).mockReturnValue({ data, isPending } as UpcomingQuery);
}

describe('PeopleList', () => {
  it('lists each followed person with progress and what comes next', () => {
    givenPeople({ data: [VILLENEUVE, GERWIG] });
    givenUpcoming([DUNE]);

    render(<PeopleList />, { wrapper: Wrapper });

    const following = screen.getByRole('region', { name: 'Стежите 2' });
    const villeneuve = within(following).getByRole('link', { name: /Дені Вільнев/ });
    expect(villeneuve).toHaveAttribute('href', '/people/137427-denis-villeneuve');
    expect(villeneuve).toHaveTextContent('7 з 25 переглянуто');
    expect(villeneuve).toHaveTextContent('Скоро: «Дюна: Частина третя», 15 груд');
    expect(within(villeneuve).getByRole('meter', { name: 'Переглянуто' })).toBeInTheDocument();
    expect(within(following).getByRole('link', { name: /Ґрета Ґервіґ/ })).not.toHaveTextContent(
      'Скоро',
    );
  });

  it('shows the coming titles of followed people with their names', () => {
    givenPeople({ data: [VILLENEUVE] });
    givenUpcoming([DUNE, { ...DUNE, tmdbId: 2, title: 'Без сторінки', media: null }]);

    render(<PeopleList />, { wrapper: Wrapper });

    const rail = screen.getByRole('list', { name: 'Скоро від тих, за ким стежите' });
    expect(within(rail).getByRole('link', { name: /Дюна: Частина третя/ })).toHaveAttribute(
      'href',
      '/movies/dune-part-three',
    );
    expect(within(rail).getAllByText('Дені Вільнев')).toHaveLength(2);
    expect(within(rail).getByText('Без сторінки').closest('a')).toBeNull();
    expect(
      within(rail).getByRole('button', { name: 'Зберегти: Дюна: Частина третя' }),
    ).toBeInTheDocument();
    expect(
      within(rail).queryByRole('button', { name: 'Зберегти: Без сторінки' }),
    ).not.toBeInTheDocument();
  });

  it('leaves the coming titles out when there are none', () => {
    givenPeople({ data: [VILLENEUVE] });
    givenUpcoming([]);

    render(<PeopleList />, { wrapper: Wrapper });

    expect(
      screen.queryByRole('list', { name: 'Скоро від тих, за ким стежите' }),
    ).not.toBeInTheDocument();
  });

  it('explains how to follow someone when the viewer follows nobody', () => {
    givenPeople({ data: [] });
    givenUpcoming([]);

    render(<PeopleList />, { wrapper: Wrapper });

    expect(screen.getByText('Поки ні за ким не стежите')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Перейти в Огляд' })).toHaveAttribute(
      'href',
      '/browse',
    );
  });

  it('offers a retry when the list fails to load', () => {
    const refetch = jest.fn();
    givenPeople({ isError: true, refetch });
    givenUpcoming(undefined);

    render(<PeopleList />, { wrapper: Wrapper });

    expect(screen.getByText('Не вдалося завантажити список')).toBeInTheDocument();
  });

  it('shows one skeleton row per followed person until the list loads', () => {
    givenPeople({ isPending: true });
    givenUpcoming(undefined, true);

    const { container } = render(<PeopleList />, { wrapper: Wrapper });

    expect(screen.getByRole('status')).toHaveTextContent('Завантаження');
    expect(container.querySelectorAll('ul')[1]?.children).toHaveLength(3);
  });

  it('shows the followed people while the coming titles still load', () => {
    givenPeople({ data: [VILLENEUVE] });
    givenUpcoming(undefined, true);

    const { container } = render(<PeopleList />, { wrapper: Wrapper });

    expect(screen.getByRole('link', { name: /Дені Вільнев/ })).toBeInTheDocument();
    expect(container.querySelectorAll('.skeleton').length).toBeGreaterThan(0);
  });

  it('leaves the coming titles out when they fail to load', () => {
    givenPeople({ data: [VILLENEUVE] });
    jest.mocked(useFollowedUpcoming).mockReturnValue({
      data: undefined,
      isPending: false,
      isError: true,
    } as UpcomingQuery);

    render(<PeopleList />, { wrapper: Wrapper });

    expect(screen.queryByText('Скоро від тих, за ким стежите')).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Дені Вільнев/ })).toBeInTheDocument();
  });

  it('goes straight to the empty state when the viewer is known to follow nobody', () => {
    jest.mocked(useFollowedPeopleCount).mockReturnValueOnce(0);
    givenPeople({ isPending: true });
    givenUpcoming(undefined, true);

    render(<PeopleList />, { wrapper: Wrapper });

    expect(screen.getByText('Поки ні за ким не стежите')).toBeInTheDocument();
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
  });

  it('shows the followed people when the followed ids fail to load', () => {
    jest.mocked(useFollowedPeopleCount).mockReturnValueOnce(undefined);
    givenPeople({ data: [VILLENEUVE, GERWIG] });
    givenUpcoming([DUNE]);

    render(<PeopleList />, { wrapper: Wrapper });

    expect(screen.getByRole('link', { name: /^Дені Вільнев/ })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /^Ґрета Ґервіґ/ })).toBeInTheDocument();
    expect(screen.getByRole('list', { name: 'Скоро від тих, за ким стежите' })).toBeInTheDocument();
  });
});
