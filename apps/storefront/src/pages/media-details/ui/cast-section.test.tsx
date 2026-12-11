import type { ComponentProps } from 'react';
import { render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { peopleApi, type KnownPeople } from '@/shared/api';
import { I18nProvider, getDictionary } from '@/shared/i18n';
import type { CastMember } from '../model/credits';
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

const cast: CastMember[] = [
  {
    id: 'tmdb:1190668',
    tmdbId: 1190668,
    name: 'Тімоті Шаламе',
    role: { role: 'Пол Атрід', moreCount: 0 },
    href: '/people/1190668-timothee-chalamet',
  },
  { id: 'imdb:nm1', name: 'Без сторінки', role: { role: 'Фрімен', moreCount: 2 } },
];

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
        <CastSection {...SECTION} cast={cast} {...props} />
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
  it('names the section without counts and links to the whole cast once', () => {
    renderSection();

    expect(screen.getByRole('heading', { name: 'Актори' })).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Усі актори' })).toBeNull();
    const all = screen.getByRole('link', { name: 'Усі 87 акторів' });
    expect(all).toHaveAttribute('href', '/movies/dyuna-chastyna-druha/cast');
    expect(all).not.toHaveClass('hidden');
  });

  it('keeps the link for a desktop row too narrow for every card when the whole cast is shown', () => {
    renderSection({ castCount: 2 });

    const all = screen.getByRole('link', { name: 'Усі 2 актори' });
    expect(all).toHaveClass('hidden', 'md:@max-[16rem]:flex');
  });

  it('hides from a narrow desktop row the cards that would wrap to a second row', () => {
    const { container } = renderSection();

    const [first, second] = container.querySelectorAll('li');
    expect(first?.className).not.toContain('hidden');
    expect(second).toHaveClass('md:@max-[16rem]:hidden');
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

  it('shows the first of several roles and how many more there are', () => {
    renderSection();

    expect(screen.getByText('Фрімен')).toBeInTheDocument();
    expect(screen.getByText('+2')).toHaveAttribute('aria-hidden', 'true');
    expect(screen.getByText('і ще 2 ролі')).toHaveClass('sr-only');
  });

  it('shows a cast member without a person page as plain text', () => {
    renderSection();

    expect(screen.getByText('Без сторінки').closest('a')).toBeNull();
  });

  it('lets the cards take focus instead of the scroll region when every card is a link', () => {
    const { container } = renderSection({ cast: cast.filter((member) => member.href) });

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
      expect(container.querySelectorAll('img')).toHaveLength(0);
    });

    it('fans the library posters on a known cast member', async () => {
      signIn(KNOWN_CHALAMET);
      renderSection();

      const card = await screen.findByRole('link', {
        name: /^Тімоті Шаламе\s*\. Є в тайтлах твоєї бібліотеки: «Маленькі жінки», «Дюна»\s*Пол Атрід$/,
      });
      expect(peopleApi.getKnownPeople).toHaveBeenCalledWith('dune-part-two');
      expect(card.querySelectorAll('[aria-hidden] img')).toHaveLength(2);
      expect(screen.getByRole('heading', { name: 'Актори' })).toBeInTheDocument();
    });

    it('shows no badge when nothing in the library matches', async () => {
      signIn({ people: [] });
      const { container } = renderSection();

      await waitFor(() => expect(peopleApi.getKnownPeople).toHaveBeenCalled());
      expect(peopleApi.getKnownPeople).toHaveBeenCalledTimes(1);
      expect(container.querySelectorAll('img')).toHaveLength(0);
    });
  });
});
