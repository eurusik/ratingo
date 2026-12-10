import type { ComponentProps } from 'react';
import { render, screen } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { peopleApi, type KnownPeople } from '@/shared/api';
import { I18nProvider, getDictionary } from '@/shared/i18n';
import type { Credits } from '../model/credits';
import { CastSection } from './cast-section';

const auth = { user: null as { id: string } | null, isAuthenticated: false };

jest.mock('@ratingo/web-core/auth', () => ({ useAuth: () => auth }));
jest.mock('@/shared/api', () => ({
  ...jest.requireActual('@/shared/api'),
  peopleApi: { getKnownPeople: jest.fn() },
}));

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

const credits: Credits = {
  cast: [
    {
      id: 'tmdb:1190668',
      tmdbId: 1190668,
      name: 'Тімоті Шаламе',
      character: 'Пол Атрід',
      href: '/people/1190668-timothee-chalamet',
    },
    { id: 'imdb:nm1', name: 'Без сторінки' },
  ],
  directors: [{ id: 'tmdb:137427', name: 'Дені Вільнев', href: '/people/137427-denis-villeneuve' }],
  writers: [
    { id: 'tmdb:137427', name: 'Дені Вільнев', href: '/people/137427-denis-villeneuve' },
    { id: 'tmdb:79', name: 'Джон Спейгтс', href: '/people/79-jon-spaihts', rel: 'nofollow' },
  ],
  creators: [],
};

const SECTION = {
  mediaItemId: 'dune-part-two',
  type: 'movie',
  slug: 'dyuna-chastyna-druha',
  castCount: 87,
  locale: 'uk',
} as const;

function renderSection(props: Partial<ComponentProps<typeof CastSection>> = {}) {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={queryClient}>
      <I18nProvider locale="uk" dictionary={getDictionary('uk')}>
        <CastSection {...SECTION} credits={credits} {...props} />
      </I18nProvider>
    </QueryClientProvider>,
  );
}

function signIn(knownPeople: KnownPeople) {
  auth.user = { id: 'user-1' };
  auth.isAuthenticated = true;
  jest.mocked(peopleApi.getKnownPeople).mockResolvedValue(knownPeople);
}

const KNOWN_CHALAMET: KnownPeople = {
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
      tmdbId: 137427,
      inCast: false,
      inCrew: true,
      titles: [{ type: 'movie', slug: 'prybuttia', title: 'Прибуття', posterPath: '/arrival.jpg' }],
    },
  ],
};

beforeEach(() => {
  auth.user = null;
  auth.isAuthenticated = false;
  jest.mocked(peopleApi.getKnownPeople).mockReset();
});

describe('CastSection', () => {
  it('counts the whole cast in the heading and links to it', () => {
    renderSection();

    expect(screen.getByRole('heading', { name: 'Актори 87' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Усі актори' })).toHaveAttribute(
      'href',
      '/movies/dyuna-chastyna-druha/cast',
    );
    expect(screen.getByRole('link', { name: 'Усі 87 акторів' })).toHaveAttribute(
      'href',
      '/movies/dyuna-chastyna-druha/cast',
    );
  });

  it('leaves out the count and the links when the cast count is unknown', () => {
    renderSection({ castCount: 0 });

    expect(screen.getByRole('heading', { name: 'Актори' })).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Усі актори' })).toBeNull();
  });

  it('counts the cast but leaves out the links when every actor is already shown', () => {
    renderSection({ castCount: 2 });

    expect(screen.getByRole('heading', { name: 'Актори 2' })).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Усі актори' })).toBeNull();
    expect(screen.queryByRole('link', { name: /^Усі 2/ })).toBeNull();
  });

  it('does not prefetch person pages, which would sync each person from TMDB', () => {
    renderSection();

    const people = screen
      .getAllByRole('link')
      .filter((link) => link.getAttribute('href')?.startsWith('/people/'));
    expect(people).not.toHaveLength(0);
    for (const link of people) expect(link).toHaveAttribute('data-prefetch', 'false');
  });

  it('links a cast member with the name and the character', () => {
    renderSection();

    expect(screen.getByRole('link', { name: 'Тімоті Шаламе Пол Атрід' })).toHaveAttribute(
      'href',
      '/people/1190668-timothee-chalamet',
    );
  });

  it('shows a cast member without a person page as plain text', () => {
    renderSection();

    expect(screen.getByText('Без сторінки').closest('a')).toBeNull();
  });

  it('links each crew name under a gender-neutral role', () => {
    renderSection();

    expect(screen.getByText('Режисура')).toBeInTheDocument();
    expect(screen.getAllByRole('link', { name: 'Дені Вільнев' })).toHaveLength(2);
    expect(screen.getByRole('link', { name: 'Джон Спейгтс' })).toHaveAttribute(
      'href',
      '/people/79-jon-spaihts',
    );
    expect(screen.getByRole('link', { name: 'Джон Спейгтс' })).toHaveAttribute('rel', 'nofollow');
    expect(screen.getByRole('link', { name: 'Тімоті Шаламе Пол Атрід' })).not.toHaveAttribute(
      'rel',
    );
    expect(screen.getByText('Сценарій').parentElement).toHaveTextContent(
      'Сценарій Дені Вільнев, Джон Спейгтс',
    );
  });

  it('lets the cards take focus instead of the scroll region when every card is a link', () => {
    const linked = { ...credits, cast: credits.cast.filter((member) => member.href) };
    const { container } = renderSection({ credits: linked });

    expect(container.querySelector('[data-slot="scroll-shadow"]')).not.toHaveAttribute('tabindex');
  });

  it('keeps the scroll region focusable while any card is not a link', () => {
    const { container } = renderSection();

    expect(container.querySelector('[data-slot="scroll-shadow"]')).toHaveAttribute('tabindex', '0');
  });

  describe('library badge', () => {
    it('asks nothing and shows nothing for a guest', () => {
      const { container } = renderSection();

      expect(peopleApi.getKnownPeople).not.toHaveBeenCalled();
      expect(screen.getByRole('heading', { name: 'Актори 87' })).toBeInTheDocument();
      expect(container.querySelectorAll('img')).toHaveLength(0);
    });

    it('fans the library posters on a known cast member and counts known cast in the heading', async () => {
      signIn(KNOWN_CHALAMET);
      renderSection();

      const card = await screen.findByRole('link', {
        name: /^Тімоті Шаламе\s*\. Є в тайтлах твоєї бібліотеки: «Маленькі жінки», «Дюна»\s*Пол Атрід$/,
      });
      expect(peopleApi.getKnownPeople).toHaveBeenCalledWith('dune-part-two');
      expect(card.querySelectorAll('[aria-hidden] img')).toHaveLength(2);
      expect(
        screen.getByRole('heading', { name: 'Актори 87 · 1 знайоме обличчя' }),
      ).toBeInTheDocument();
    });

    it('shows no badge and no count when nothing in the library matches', async () => {
      signIn({ people: [] });
      const { container } = renderSection();

      await screen.findByRole('heading', { name: 'Актори 87' });
      expect(peopleApi.getKnownPeople).toHaveBeenCalledTimes(1);
      expect(container.querySelectorAll('img')).toHaveLength(0);
    });
  });
});
