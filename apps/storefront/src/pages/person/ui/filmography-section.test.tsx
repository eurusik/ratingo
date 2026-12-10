import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { peopleApi, type PersonCreditsPage, type PersonPage } from '@/shared/api';
import { I18nProvider, getDictionary } from '@/shared/i18n';
import { filmographyGroups } from '../model/filmography-groups';
import { MissingTitleOpenerContext } from '../model/missing-title-opener';
import { creditFixture, personFixture } from '../model/person-fixtures.testing';
import { FilmographySection } from './filmography-section';

jest.mock('next/navigation', () => ({ useRouter: () => ({ push: jest.fn() }) }));
jest.mock('@/features/save-to-library', () => ({ SaveButton: () => null }));
jest.mock('@/shared/api', () => ({
  peopleApi: { getCredits: jest.fn() },
  SKIP_BROWSER_CACHE: 'skip-browser-cache',
}));

const getCredits = jest.mocked(peopleApi.getCredits);

const DUNE_3 = creditFixture({ tmdbId: 1, title: 'Дюна: Частина третя', isUpcoming: true });
const DUNE = creditFixture({ tmdbId: 2, title: 'Дюна' });
const ARRIVAL = creditFixture({ tmdbId: 3, title: 'Прибуття' });
const INCENDIES = creditFixture({ tmdbId: 4, title: 'Пожежі', media: null });

function page(credits = [ARRIVAL], hasMore = false): PersonCreditsPage {
  return { group: 'directing', data: credits, meta: { count: credits.length, hasMore } };
}

function renderSection(person: PersonPage, hidden = [DUNE_3]) {
  const groups = filmographyGroups(person.groups, person.defaultGroup, hidden);
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <I18nProvider locale="uk" dictionary={getDictionary('uk')}>
        <MissingTitleOpenerContext value={jest.fn()}>
          <FilmographySection
            person={person}
            groups={groups}
            startGroup={groups[0].group}
            hidden={hidden}
            loadedAt={Date.now()}
          />
        </MissingTitleOpenerContext>
      </I18nProvider>
    </QueryClientProvider>,
  );
}

function grid() {
  return screen.getByRole('list', { name: /^Фільмографія:/ });
}

describe('FilmographySection', () => {
  beforeEach(() => getCredits.mockReset());

  it('shows the first page from the server without a request, minus the titles coming up', () => {
    renderSection(personFixture({ credits: [DUNE_3, DUNE, INCENDIES] }));

    expect(within(grid()).getByRole('link', { name: 'Дюна' })).toHaveAttribute(
      'href',
      '/movies/dune',
    );
    expect(within(grid()).queryByText('Дюна: Частина третя')).not.toBeInTheDocument();
    expect(within(grid()).getByText('Пожежі')).toBeInTheDocument();
    expect(within(grid()).queryByRole('link', { name: 'Пожежі' })).not.toBeInTheDocument();
    expect(
      within(grid()).getByRole('button', { name: 'Відкрити «Пожежі»: додамо в Ratingo' }),
    ).toBeInTheDocument();
    expect(within(grid()).getByText('Немає в Ratingo')).toBeInTheDocument();
    expect(screen.queryByText(/робіт/)).not.toBeInTheDocument();
    expect(getCredits).not.toHaveBeenCalled();
  });

  it('loads the chosen role and offers its counts', async () => {
    getCredits.mockResolvedValue(page([ARRIVAL]));
    renderSection(personFixture({ credits: [DUNE] }));

    fireEvent.click(screen.getByRole('radio', { name: /Сценарії/ }));

    expect(await within(grid()).findByText('Прибуття')).toBeInTheDocument();
    expect(getCredits).toHaveBeenCalledWith(
      137427,
      {
        group: 'writing',
        type: undefined,
        sort: 'newest',
        limit: 24,
        offset: 0,
      },
      'skip-browser-cache',
    );
  });

  it('offers the type menu only for a role with both movies and shows', () => {
    renderSection(
      personFixture({
        groups: [
          { group: 'directing', total: 3, movies: 3, shows: 0, upcoming: 0 },
          { group: 'acting', total: 4, movies: 2, shows: 2, upcoming: 0 },
        ],
      }),
    );

    expect(screen.queryByRole('button', { name: /^Тип:/ })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Сортування: Новіші' })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('radio', { name: /Акторські ролі/ }));

    expect(screen.getByRole('button', { name: 'Тип: Фільми й серіали' })).toBeInTheDocument();
  });

  it('hides the role chips when there is only one role', () => {
    renderSection(
      personFixture({
        groups: [{ group: 'directing', total: 3, movies: 3, shows: 0, upcoming: 0 }],
      }),
    );

    expect(screen.queryByRole('radiogroup', { name: 'Роль' })).not.toBeInTheDocument();
  });

  it('pages on with the offset of the titles already loaded', async () => {
    getCredits.mockResolvedValue(page([ARRIVAL]));
    renderSection(personFixture({ credits: [DUNE_3, DUNE], hasMore: true }));

    fireEvent.click(screen.getByRole('button', { name: 'Показати ще' }));

    expect(await within(grid()).findByText('Прибуття')).toBeInTheDocument();
    expect(getCredits).toHaveBeenCalledWith(
      137427,
      {
        group: 'directing',
        type: undefined,
        sort: 'newest',
        limit: 24,
        offset: 2,
      },
      'skip-browser-cache',
    );
  });

  it('offers a retry when the next page fails', async () => {
    getCredits.mockRejectedValueOnce(new Error('offline')).mockResolvedValueOnce(page([ARRIVAL]));
    renderSection(personFixture({ credits: [DUNE], hasMore: true }));

    fireEvent.click(screen.getByRole('button', { name: 'Показати ще' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Спробувати ще раз' }));

    await waitFor(() => expect(within(grid()).getByText('Прибуття')).toBeInTheDocument());
    expect(screen.getByRole('link', { name: 'Дюна' })).toBeInTheDocument();
  });

  it('says so when a filter has no titles', async () => {
    getCredits.mockResolvedValue(page([]));
    renderSection(personFixture({ credits: [DUNE] }));

    fireEvent.click(screen.getByRole('radio', { name: /Сценарії/ }));

    expect(await screen.findByText('Тут поки немає тайтлів.')).toBeInTheDocument();
  });

  it('counts the titles shown in «Скоро» out of the role chips', () => {
    renderSection(personFixture({ credits: [DUNE] }));

    expect(screen.getByRole('radio', { name: /Режисура/ })).toHaveTextContent('Режисура24');
    expect(screen.getByRole('radio', { name: /Сценарії/ })).toHaveTextContent('Сценарії10');
  });

  it('keeps loading instead of showing the empty state when a page held only «Скоро» titles', async () => {
    getCredits.mockResolvedValue(page([ARRIVAL]));
    renderSection(personFixture({ credits: [DUNE_3], hasMore: true }));

    expect(screen.queryByText('Тут поки немає тайтлів.')).not.toBeInTheDocument();
    expect(await within(grid()).findByText('Прибуття')).toBeInTheDocument();
    expect(getCredits).toHaveBeenCalledWith(
      137427,
      expect.objectContaining({ offset: 1 }),
      'skip-browser-cache',
    );
  });
});
