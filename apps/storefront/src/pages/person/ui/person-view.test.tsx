import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { useAuth } from '@ratingo/web-core/auth';
import { peopleApi } from '@/shared/api';
import { I18nProvider, getDictionary } from '@/shared/i18n';
import { creditFixture, imageFixture, personFixture } from '../model/person-fixtures.testing';
import { personProgressKey } from '../model/use-person-progress';
import { PersonSkeleton } from './person-skeleton';
import { PersonView } from './person-view';

jest.mock('next/navigation', () => ({
  useRouter: () => ({ push: jest.fn(), back: jest.fn() }),
  usePathname: () => '/people/1-person',
}));
jest.mock('@ratingo/web-core/auth', () => ({ useAuth: jest.fn() }));
jest.mock('@/features/save-to-library', () => ({ SaveButton: () => null }));
jest.mock('@/features/follow-person', () => ({
  FollowPersonButton: () => <button type="button">Стежити</button>,
}));
jest.mock('@/shared/api', () => ({
  peopleApi: {
    getPerson: jest.fn(),
    getCredits: jest.fn(),
    getFollowedIds: jest.fn(),
    getProgress: jest.fn(),
  },
}));

const COMING = creditFixture({ tmdbId: 1, title: 'Дюна: Частина третя', isUpcoming: true });
const KNOWN = creditFixture({ tmdbId: 2, title: 'Прибуття' });

function signIn(isAuthenticated: boolean) {
  jest
    .mocked(useAuth)
    .mockReturnValue({ isAuthenticated, isLoading: false } as ReturnType<typeof useAuth>);
}

function renderView(
  person = personFixture(),
  client = new QueryClient({ defaultOptions: { queries: { retry: false } } }),
) {
  render(
    <QueryClientProvider client={client}>
      <I18nProvider locale="uk" dictionary={getDictionary('uk')}>
        <PersonView initialPerson={person} today="2026-12-10" loadedAt={Date.now()} />
      </I18nProvider>
    </QueryClientProvider>,
  );
}

function renderSkeleton() {
  return render(
    <QueryClientProvider client={new QueryClient()}>
      <PersonSkeleton label="Завантаження…" />
    </QueryClientProvider>,
  );
}

describe('PersonView', () => {
  beforeEach(() => signIn(false));
  afterEach(() => jest.clearAllMocks());

  it('shows the hero, the follow hint and every section with data to a guest', () => {
    renderView(personFixture({ comingUp: [COMING], knownFor: [KNOWN] }));

    expect(screen.getByRole('heading', { level: 1, name: 'Дені Вільнев' })).toBeInTheDocument();
    expect(screen.getByText('Режисура · 59 років')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Стежити' })).toBeInTheDocument();
    expect(
      screen.getByText('Сповістимо про новий фільм чи серіал цієї людини'),
    ).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Скоро' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Найвідоміше' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Фільмографія' })).toBeInTheDocument();
    expect(screen.queryByRole('meter', { name: /^Переглянуто/ })).not.toBeInTheDocument();
    expect(peopleApi.getFollowedIds).not.toHaveBeenCalled();
  });

  it('fades the texts in and leaves the photo that has just arrived in place', () => {
    const animate = jest.fn(() => ({ pause: jest.fn(), play: jest.fn() }));
    Object.defineProperty(HTMLElement.prototype, 'animate', { value: animate, configurable: true });
    renderView(personFixture({ profile: imageFixture('/photo.jpg') }));
    const faded = animate.mock.contexts as HTMLElement[];
    const isFaded = (element: Element | null) => faded.some((block) => block.contains(element));
    Reflect.deleteProperty(HTMLElement.prototype, 'animate');

    expect(isFaded(screen.getByRole('heading', { level: 1 }))).toBe(true);
    expect(isFaded(screen.getByRole('button', { name: 'Стежити' }))).toBe(true);
    expect(isFaded(document.querySelector('[data-shared-art-target]'))).toBe(false);
  });

  it('hides the sections that have no data', () => {
    renderView(
      personFixture({
        biography: null,
        comingUp: [],
        knownFor: [],
        groups: [],
        defaultGroup: null,
        credits: [],
      }),
    );

    expect(screen.queryByRole('heading', { name: 'Скоро' })).not.toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Найвідоміше' })).not.toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Фільмографія' })).not.toBeInTheDocument();
    expect(screen.getByText('59 років')).toBeInTheDocument();
  });

  it('shows a deceased person with the years of life, no follow and nothing coming up', () => {
    renderView(personFixture({ deathday: '2025-01-16', comingUp: [COMING], knownFor: [KNOWN] }));

    expect(screen.getByText('Режисура · 1967–2025')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Стежити' })).not.toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Скоро' })).not.toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Найвідоміше' })).toBeInTheDocument();
  });

  it('marks an English bio and keeps its language for screen readers', () => {
    renderView(personFixture({ biography: 'Canadian director.', biographyLanguage: 'en' }));

    expect(
      screen.getByText('Українського опису ще немає, показуємо англійський'),
    ).toBeInTheDocument();
    expect(screen.getByText('Canadian director.')).toHaveAttribute('lang', 'en');
  });

  it('credits Ukrainian Wikipedia under a bio taken from it', () => {
    const articleUrl = 'https://uk.wikipedia.org/wiki/%D0%94%D0%B5%D0%BD%D1%96';
    renderView(
      personFixture({
        biography: 'Дені Вільнев — канадський кінорежисер.',
        biographySource: 'wikipedia',
        biographySourceUrl: articleUrl,
      }),
    );

    const link = screen.getByRole('link', { name: 'Вікіпедія (відкриється в новій вкладці)' });
    expect(link).toHaveAttribute('href', articleUrl);
    expect(link).toHaveAttribute('target', '_blank');
    expect(link).toHaveAttribute('rel', 'noopener noreferrer');
    expect(screen.getByText('Текст:')).toBeInTheDocument();
    const license = screen.getByRole('link', {
      name: 'CC BY-SA 4.0 (відкриється в новій вкладці)',
    });
    expect(license).toHaveAttribute(
      'href',
      'https://creativecommons.org/licenses/by-sa/4.0/deed.uk',
    );
    expect(license).toHaveAttribute('target', '_blank');
    expect(license).toHaveAttribute('rel', 'noopener noreferrer');
    expect(
      screen.queryByText('Українського опису ще немає, показуємо англійський'),
    ).not.toBeInTheDocument();
  });

  it('shows no source line under a TMDB bio', () => {
    renderView(personFixture());

    expect(screen.queryByRole('link', { name: /Вікіпедія/ })).not.toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /CC BY-SA/ })).not.toBeInTheDocument();
  });

  it('shows a stub with its photo and a filmography that is still coming', () => {
    renderView(
      personFixture({
        isStub: true,
        profile: imageFixture('butler.jpg'),
        biography: null,
        birthday: null,
        groups: [],
        defaultGroup: null,
        credits: [],
      }),
    );

    expect(screen.getByRole('button', { name: 'Стежити' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Фільмографія' })).toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent('Підтягуємо фільмографію…');
    expect(screen.queryByRole('button', { name: /Оновити|Спробувати/ })).not.toBeInTheDocument();
  });

  it('shows the progress of a followed person to a signed-in viewer', async () => {
    signIn(true);
    jest.mocked(peopleApi.getFollowedIds).mockResolvedValue([137427]);
    jest.mocked(peopleApi.getProgress).mockResolvedValue({
      groups: [{ group: 'directing', seen: 7, inProgress: 0, total: 25, inCatalog: 20 }],
      mainGroup: 'directing',
      nextToWatch: {
        mediaType: 'movie',
        tmdbId: 181886,
        mediaItemId: 'enemy-id',
        title: 'Ворог',
        slug: 'enemy',
        poster: null,
        releaseDate: '2013-09-08',
      },
    });
    renderView();

    const card = await screen.findByRole('region', { name: 'Режисура' });
    expect(within(card).getByRole('meter', { name: 'Переглянуто 7 з 25' })).toBeInTheDocument();
    expect(within(card).getByText('переглянуто')).toBeInTheDocument();
    const next = within(card).getByRole('link', { name: /Далі/ });
    expect(next).toHaveTextContent('ДаліВорог');
    expect(next).toHaveAttribute('href', '/movies/enemy');
    expect(
      screen.queryByText('Сповістимо про новий фільм чи серіал цієї людини'),
    ).not.toBeInTheDocument();
  });

  it('shows progress without following, with the other seen groups and without empty ones', async () => {
    signIn(true);
    jest.mocked(peopleApi.getFollowedIds).mockResolvedValue([]);
    jest.mocked(peopleApi.getProgress).mockResolvedValue({
      groups: [
        { group: 'acting', seen: 0, inProgress: 0, total: 22, inCatalog: 20 },
        { group: 'directing', seen: 2, inProgress: 0, total: 5, inCatalog: 5 },
        { group: 'writing', seen: 1, inProgress: 0, total: 3, inCatalog: 3 },
      ],
      mainGroup: 'directing',
      nextToWatch: null,
    });
    renderView();

    const card = await screen.findByRole('region', { name: 'Режисура' });
    expect(within(card).getByRole('meter', { name: 'Переглянуто 2 з 5' })).toBeInTheDocument();
    expect(within(card).getAllByRole('meter')).toHaveLength(1);
    const others = within(card).getAllByRole('listitem');
    expect(others).toHaveLength(1);
    expect(others[0]).toHaveTextContent('Сценарії');
    expect(others[0]).toHaveTextContent('Переглянуто 1 з 3');
    expect(card).not.toHaveTextContent('Акторські ролі');
  });

  it('invites to start when nothing of the person is seen yet', async () => {
    signIn(true);
    jest.mocked(peopleApi.getFollowedIds).mockResolvedValue([]);
    jest.mocked(peopleApi.getProgress).mockResolvedValue({
      groups: [{ group: 'directing', seen: 0, inProgress: 0, total: 13, inCatalog: 13 }],
      mainGroup: 'directing',
      nextToWatch: {
        mediaType: 'movie',
        tmdbId: 273481,
        mediaItemId: 'sicario-id',
        title: 'Сікаріо',
        slug: 'sicario',
        poster: null,
        releaseDate: '2015-09-18',
      },
    });
    renderView();

    const card = await screen.findByRole('region', { name: 'Режисура' });
    expect(card).toHaveTextContent('13 робіт');
    expect(within(card).queryByRole('meter')).not.toBeInTheDocument();
    const start = within(card).getByRole('link', { name: /Почніть з/ });
    expect(start).toHaveAttribute('href', '/movies/sicario');
    expect(start.querySelector('.poster-outline')).toBeNull();
  });

  it('says everything is watched and points to the nearest upcoming work', async () => {
    signIn(true);
    jest.mocked(peopleApi.getFollowedIds).mockResolvedValue([]);
    jest.mocked(peopleApi.getProgress).mockResolvedValue({
      groups: [{ group: 'directing', seen: 22, inProgress: 0, total: 22, inCatalog: 20 }],
      mainGroup: 'directing',
      nextToWatch: null,
    });
    renderView(
      personFixture({
        comingUp: [{ ...COMING, media: { ...COMING.media!, slug: 'dune-part-three' } }],
      }),
    );

    const card = await screen.findByRole('region', { name: 'Режисура' });
    expect(card).toHaveTextContent('Усе переглянуто');
    expect(within(card).getByRole('meter', { name: 'Переглянуто 22 з 22' })).toBeInTheDocument();
    const coming = within(card).getByRole('link', { name: /Далі вийде/ });
    expect(coming).toHaveTextContent('Далі вийдеДюна: Частина третя');
    expect(coming).toHaveAttribute('href', '/movies/dune-part-three');
  });

  it('reports one progress view and the tile a viewer opens', async () => {
    const gtag = jest.fn();
    window.gtag = gtag;
    signIn(true);
    jest.mocked(peopleApi.getFollowedIds).mockResolvedValue([]);
    jest.mocked(peopleApi.getProgress).mockResolvedValue({
      groups: [{ group: 'directing', seen: 0, inProgress: 0, total: 13, inCatalog: 13 }],
      mainGroup: 'directing',
      nextToWatch: {
        mediaType: 'movie',
        tmdbId: 273481,
        mediaItemId: 'sicario-id',
        title: 'Сікаріо',
        slug: 'sicario',
        poster: null,
        releaseDate: '2015-09-18',
      },
    });
    renderView();

    const card = await screen.findByRole('region', { name: 'Режисура' });
    fireEvent.click(within(card).getByRole('link', { name: /Почніть з/ }));

    const events = gtag.mock.calls.filter(([kind]) => kind === 'event');
    expect(events).toEqual([
      [
        'event',
        'person_progress_view',
        { main_group: 'directing', state: 'zero', ratio_bucket: '0' },
      ],
      [
        'event',
        'open_title',
        { origin: 'person_progress', media_type: 'movie', in_catalog: 'true', slot: 'start' },
      ],
    ]);
    delete window.gtag;
  });

  it('shows progress for a deceased person nobody can follow any more', async () => {
    signIn(true);
    jest.mocked(peopleApi.getFollowedIds).mockResolvedValue([]);
    jest.mocked(peopleApi.getProgress).mockResolvedValue({
      groups: [{ group: 'directing', seen: 7, inProgress: 0, total: 13, inCatalog: 13 }],
      mainGroup: 'directing',
      nextToWatch: null,
    });
    renderView(personFixture({ deathday: '1999-03-07' }));

    expect(await screen.findByRole('region', { name: 'Режисура' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Стежити' })).not.toBeInTheDocument();
  });

  it('never asks a guest for progress', () => {
    renderView();

    expect(peopleApi.getProgress).not.toHaveBeenCalled();
    expect(document.querySelector('[data-person-block="progress"]')).toBeNull();
  });
});

function blocksOf(root: ParentNode): string[] {
  return [...root.querySelectorAll('[data-person-block]')].map(
    (block) => block.getAttribute('data-person-block') ?? '',
  );
}

describe('follow block', () => {
  afterEach(() => jest.clearAllMocks());

  it('keeps the hint line hidden but in place until the session is known', () => {
    jest
      .mocked(useAuth)
      .mockReturnValue({ isLoading: true, isAuthenticated: false } as ReturnType<typeof useAuth>);
    renderView();

    const hint = screen.getByText('Сповістимо про новий фільм чи серіал цієї людини');
    expect(hint).toHaveClass('invisible');
    expect(hint).toHaveAttribute('aria-hidden', 'true');
  });

  it('lets a follower of a deceased person reach the follow settings', async () => {
    signIn(true);
    jest.mocked(peopleApi.getFollowedIds).mockResolvedValue([137427]);
    jest
      .mocked(peopleApi.getProgress)
      .mockResolvedValue({ groups: [], mainGroup: null, nextToWatch: null });
    renderView(personFixture({ deathday: '2025-01-16' }));

    expect(await screen.findByRole('button', { name: 'Стежити' })).toBeInTheDocument();
    expect(
      screen.queryByText('Сповістимо про новий фільм чи серіал цієї людини'),
    ).not.toBeInTheDocument();
  });
});

describe('progress slot', () => {
  beforeEach(() => {
    signIn(true);
    jest.mocked(peopleApi.getFollowedIds).mockResolvedValue([137427]);
  });
  afterEach(() => jest.clearAllMocks());

  it.each([
    [
      'the request fails',
      () => jest.mocked(peopleApi.getProgress).mockRejectedValue(new Error('500')),
    ],
    [
      'there is nothing to count',
      () =>
        jest
          .mocked(peopleApi.getProgress)
          .mockResolvedValue({ groups: [], mainGroup: null, nextToWatch: null }),
    ],
  ])('folds the placeholder away smoothly when %s', async (_case, arrange) => {
    arrange();
    renderView();
    const slot = document.querySelector('[data-person-block="progress"] > div');
    expect(slot).toHaveAttribute('aria-hidden', 'false');

    await waitFor(() => expect(slot).toHaveAttribute('aria-hidden', 'true'));
    expect(slot).toBeInTheDocument();
  });

  it('leaves no progress column when the page already knows that there is nothing to count', () => {
    const client = new QueryClient({ defaultOptions: { queries: { staleTime: Infinity } } });
    client.setQueryData(personProgressKey(137427), {
      groups: [],
      mainGroup: null,
      nextToWatch: null,
    });
    renderView(personFixture(), client);

    expect(document.querySelector('[data-person-block="progress"]')).toBeNull();
  });

  it('shows no placeholder for a person without a filmography', () => {
    jest.mocked(peopleApi.getProgress).mockReturnValue(new Promise(() => {}));
    renderView(personFixture({ groups: [], defaultGroup: null, credits: [] }));

    expect(document.querySelector('[data-person-block="progress"]')).toBeNull();
  });
});

describe('PersonSkeleton parity with PersonView', () => {
  beforeEach(() => signIn(false));
  afterEach(() => jest.clearAllMocks());

  it('draws the same blocks, hero grid and filmography head as a guest page with one role', () => {
    const { container: skeleton } = renderSkeleton();
    const skeletonBlocks = blocksOf(skeleton);
    const skeletonGrid = skeleton.querySelector(
      '[data-person-block="hero"] > div:last-child',
    )?.className;
    const skeletonChips = skeleton.querySelector('[class*="grid-area:chips"]');
    skeleton.remove();
    renderView(
      personFixture({
        knownFor: [KNOWN],
        groups: [{ group: 'directing', total: 25, movies: 25, shows: 0, upcoming: 0 }],
      }),
    );

    expect(skeletonBlocks).toEqual(blocksOf(document.body));
    expect(skeletonBlocks).toEqual(['hero', 'known-for', 'filmography']);
    expect(skeletonGrid).toBe(
      document.querySelector('[data-person-block="hero"] > div:last-child')?.className,
    );
    expect(skeletonChips).toBeNull();
    expect(document.querySelector('[class*="grid-area:chips"]')).toBeNull();
  });

  it('adds the progress card inside the hero for any signed-in viewer', async () => {
    signIn(true);
    jest.mocked(peopleApi.getFollowedIds).mockResolvedValue([]);
    jest.mocked(peopleApi.getProgress).mockResolvedValue({
      groups: [{ group: 'directing', seen: 7, inProgress: 0, total: 25, inCatalog: 20 }],
      mainGroup: 'directing',
      nextToWatch: null,
    });
    renderView(personFixture({ knownFor: [KNOWN] }));

    await screen.findByRole('region', { name: 'Режисура' });
    expect(blocksOf(document.body)).toEqual(['hero', 'progress', 'known-for', 'filmography']);
  });
});

const AREA_ORDER = ['title', 'actions', 'progress', 'bio'];

function heroAreasOf(root: ParentNode): string[] {
  const grid = root.querySelector('[data-person-block="hero"] > div:last-child');
  return [...(grid?.children ?? [])]
    .map((cell) => /\[grid-area:(\w+)\]/.exec(cell.className)?.[1] ?? '')
    .filter((area) => AREA_ORDER.includes(area));
}

describe('desktop hero order', () => {
  beforeEach(() => signIn(false));
  afterEach(() => jest.clearAllMocks());

  it('puts the follow button before a clamped bio, in the DOM and in the desktop grid', () => {
    renderView(personFixture({ biography: 'Довга біографія. '.repeat(40) }));
    const grid = document.querySelector('[data-person-block="hero"] > div:last-child');

    expect(heroAreasOf(document)).toEqual(['title', 'actions', 'bio']);
    expect(grid?.className).toContain(
      "md:[grid-template-areas:'photo_title'_'photo_actions'_'photo_bio']",
    );
    expect(document.getElementById('person-bio')).toHaveClass('line-clamp-4', 'md:line-clamp-6');
  });

  it('keeps the same order in the skeleton', () => {
    const { container } = renderSkeleton();
    const skeletonGrid = container.querySelector('[data-person-block="hero"] > div:last-child');

    expect(heroAreasOf(container)).toEqual(['title', 'actions', 'bio']);
    expect(skeletonGrid?.className).toContain(
      "md:[grid-template-areas:'photo_title'_'photo_actions'_'photo_bio']",
    );
  });
});

describe('desktop back link', () => {
  it('opens the page with a back link and keeps room for it in the skeleton', () => {
    signIn(false);
    renderView();
    const { container } = renderSkeleton();

    const hero = document.querySelector('[data-person-block="hero"]') as HTMLElement;
    const back = within(hero).getByRole('link', { name: 'Назад' });
    expect(back).toHaveAttribute('href', '/');
    expect(back.closest('[data-person-block="hero"]')?.firstElementChild).toContainElement(back);
    expect(
      container.querySelector('[data-person-block="hero"]')?.firstElementChild?.className,
    ).toBe(back.closest('[data-person-block="hero"]')?.firstElementChild?.className);
  });
});
