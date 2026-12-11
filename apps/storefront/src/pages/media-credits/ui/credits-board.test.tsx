import type { ComponentProps } from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import {
  peopleApi,
  type CastPerson,
  type KnownPeople,
  type MovieCast,
  type ShowCast,
} from '@/shared/api';
import { I18nProvider, getDictionary } from '@/shared/i18n';
import type { TitleCredits } from '../model/credit-groups';
import { CreditsBoard } from './credits-board';

const auth = { user: null as { id: string } | null, isAuthenticated: false };

jest.mock('next/navigation', () => ({ useRouter: () => ({ push: jest.fn() }) }));
jest.mock('@ratingo/web-core/auth', () => ({ useAuth: () => auth }));
jest.mock('@/shared/api', () => ({
  ...jest.requireActual('@/shared/api'),
  peopleApi: { getKnownPeople: jest.fn() },
}));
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

function castPerson(tmdbId: number, name: string, character: string, episodeCount: number) {
  return {
    tmdbId,
    slug: `person-${tmdbId}`,
    name,
    originalName: null,
    profilePath: null,
    isStub: false,
    character,
    episodeCount,
  } satisfies CastPerson;
}

const friendsCast: ShowCast = {
  castCount: 3,
  crewCount: 0,
  mainByBilling: false,
  main: [castPerson(1, 'Дженніфер Еністон', 'Rachel Green', 236)],
  recurring: [castPerson(2, 'Джеймс Майкл Тайлер', 'Gunther', 148)],
  guest: [castPerson(3, 'Брюс Вілліс', 'Paul Stevens', 3)],
};

const FRIENDS: TitleCredits = { kind: 'showCast', data: friendsCast };

function moviePerson(tmdbId: number, name: string, character: string): CastPerson {
  return {
    tmdbId,
    slug: name.toLowerCase(),
    name,
    originalName: null,
    profilePath: null,
    isStub: false,
    character,
    episodeCount: null,
  };
}

const CREDITS: TitleCredits = {
  kind: 'movieCast',
  data: {
    castCount: 3,
    crewCount: 0,
    main: [
      moviePerson(1190668, 'Тімоті Шаламе', 'Paul Atreides'),
      moviePerson(505710, 'Зендея', 'Chani'),
      moviePerson(933238, 'Ребекка Фергюсон', 'Lady Jessica'),
    ],
    other: [moviePerson(1640, 'Стеллан Скашгорд', 'Baron Harkonnen')],
  },
};

const LEADS_ONLY: TitleCredits = {
  kind: 'movieCast',
  data: { ...CREDITS.data, other: [] } as MovieCast,
};

const KNOWN: KnownPeople = {
  people: [
    {
      tmdbId: 1190668,
      inCast: true,
      inCrew: false,
      titles: [
        { type: 'movie', slug: 'malenki-zhinky', title: 'Маленькі жінки', posterPath: '/lw.jpg' },
        { type: 'movie', slug: 'dyuna', title: 'Дюна', posterPath: '/dune.jpg' },
      ],
    },
    {
      tmdbId: 505710,
      inCast: true,
      inCrew: false,
      titles: [{ type: 'show', slug: 'eiforiia', title: 'Ейфорія', posterPath: '/euphoria.jpg' }],
    },
  ],
};

function renderBoard(credits: TitleCredits = CREDITS) {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={queryClient}>
      <I18nProvider locale="uk" dictionary={getDictionary('uk')}>
        <CreditsBoard mediaItemId="dune-part-two" credits={credits} tabs={null} />
      </I18nProvider>
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  auth.user = null;
  auth.isAuthenticated = false;
  jest.mocked(peopleApi.getKnownPeople).mockReset();
});

describe('CreditsBoard library badge', () => {
  it('shows plain rows under a heading without counts for a guest', () => {
    const { container } = renderBoard();

    expect(screen.getByRole('heading', { name: 'Головні ролі' })).toBeInTheDocument();
    expect(container.querySelectorAll('[aria-hidden] img')).toHaveLength(0);
    expect(peopleApi.getKnownPeople).not.toHaveBeenCalled();
  });

  it('badges known rows and keeps the group heading plain', async () => {
    auth.user = { id: 'user-1' };
    auth.isAuthenticated = true;
    jest.mocked(peopleApi.getKnownPeople).mockResolvedValue(KNOWN);
    const { container } = renderBoard();

    expect(
      await screen.findByRole('link', {
        name: /^Зендея\s*\. Є в тайтлах твоєї бібліотеки: «Ейфорія»/,
      }),
    ).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Головні ролі' })).toBeInTheDocument();
    expect(container.querySelectorAll('[aria-hidden] img')).toHaveLength(3);
  });
});

function search(text: string) {
  fireEvent.change(screen.getByRole('searchbox'), { target: { value: text } });
}

describe('CreditsBoard', () => {
  it('leaves out the heading when the credits have a single group', () => {
    renderBoard(LEADS_ONLY);

    expect(screen.queryByRole('heading', { name: 'Головні ролі' })).toBeNull();
    expect(screen.getByRole('region', { name: 'Головні ролі' })).toBeInTheDocument();
  });

  it('links each person row to the person page without prefetching', () => {
    renderBoard();

    const row = screen.getByRole('link', { name: 'Зендея Chani' });
    expect(row.getAttribute('href')).toMatch(/^\/people\/505710-/);
    expect(row).toHaveAttribute('data-prefetch', 'false');
  });

  it('labels the guest fold with its title and count only', () => {
    renderBoard(FRIENDS);

    expect(screen.getByRole('button', { name: 'Гостьові ролі 1' })).toBeInTheDocument();
  });

  it('keeps the search status region mounted before anything is searched', () => {
    renderBoard(FRIENDS);

    expect(screen.getByRole('status')).toBeEmptyDOMElement();
  });

  it('announces the number of people found and the empty result in the same region', () => {
    renderBoard(FRIENDS);
    const status = screen.getByRole('status');

    search('пол');
    expect(status).toHaveTextContent('Знайшли 1 людину');

    search('мерседес');
    expect(status).toHaveTextContent('Нікого не знайшли за «мерседес»');
  });

  it('puts the guest fold behind a level two heading that controls its panel', () => {
    renderBoard(FRIENDS);

    const toggle = screen.getByRole('button', { name: /Гостьові ролі/ });
    expect(screen.getByRole('heading', { level: 2, name: /Гостьові ролі/ })).toContainElement(
      toggle,
    );
    expect(toggle).toHaveAttribute('aria-expanded', 'false');

    fireEvent.click(toggle);

    expect(toggle).toHaveAttribute('aria-expanded', 'true');
    expect(document.getElementById(toggle.getAttribute('aria-controls')!)).toHaveTextContent(
      'Брюс Вілліс',
    );
  });
});
