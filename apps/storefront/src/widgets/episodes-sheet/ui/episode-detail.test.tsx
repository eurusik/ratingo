import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { Episode, Season } from '@/entities/episode';
import { useAuth } from '@ratingo/web-core/auth';
import { catalogApi, moderationApi, type EpisodeOverview } from '@/shared/api';
import { I18nProvider, getDictionary } from '@/shared/i18n';
import type { EpisodesTracker } from '../model/use-episodes-tracker';
import { EpisodeDetail } from './episode-detail';

jest.mock('@ratingo/web-core/auth', () => ({ useAuth: jest.fn(() => ({ canModerate: false })) }));

jest.mock('@/shared/api', () => ({
  ...jest.requireActual('@/shared/api'),
  catalogApi: { getSeasonOverviews: jest.fn() },
  moderationApi: { getFixContext: jest.fn(), publish: jest.fn(), revert: jest.fn() },
}));

beforeAll(() => {
  Element.prototype.scrollIntoView = jest.fn();
});

const NOW = Date.parse('2026-11-28T12:00:00.000Z');
const aired = (number: number, title: string): Episode => ({
  id: `e${number}`,
  seasonNumber: 1,
  number,
  title,
  airDate: `2026-11-0${number}T20:00:00.000Z`,
  runtimeMinutes: 58,
});
const RETURN = aired(1, 'Повернення');
const TRACKS = aired(2, 'Сліди на піску');
const LIGHTHOUSE = aired(3, 'Маяк');
const SEASONS: Season[] = [{ number: 1, episodes: [RETURN, TRACKS, LIGHTHOUSE] }];

function overviews(...items: EpisodeOverview[]) {
  jest.mocked(catalogApi.getSeasonOverviews).mockResolvedValue(items);
}

function renderDetail(
  episode: Episode,
  tracker: Partial<EpisodesTracker> = {},
  layout: 'page' | 'pane' = 'page',
  locale: 'uk' | 'en' = 'uk',
) {
  const callbacks = { onOpen: jest.fn(), onBack: jest.fn(), onClose: jest.fn() };
  const fullTracker = {
    now: NOW,
    watched: new Set<string>(),
    summary: { watched: 0, aired: 3, next: RETURN },
    toggle: jest.fn(),
    ...tracker,
  } as unknown as EpisodesTracker;
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={queryClient}>
      <I18nProvider locale={locale} dictionary={getDictionary(locale)}>
        <EpisodeDetail
          layout={layout}
          show={{ mediaItemId: 'm1', slug: 'quiet-shore', seasons: SEASONS }}
          episode={episode}
          tracker={fullTracker}
          {...callbacks}
        />
      </I18nProvider>
    </QueryClientProvider>,
  );
  return { ...callbacks, tracker: fullTracker };
}

describe('EpisodeDetail', () => {
  it('beside the list it closes only itself and offers no way back to the season', () => {
    overviews();
    const { onBack, onClose } = renderDetail(TRACKS, {}, 'pane');

    expect(screen.queryByRole('button', { name: 'Сезон 1' })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Закрити опис' }));
    expect(onBack).toHaveBeenCalled();
    expect(onClose).not.toHaveBeenCalled();
  });

  it('beside the list it leaves the undo notice to the list footer', () => {
    overviews();
    renderDetail(
      TRACKS,
      {
        notice: { id: 1, message: 'Позначили 2 серії', undo: { episodeIds: [], watched: false } },
        holdNotice: jest.fn(),
      },
      'pane',
    );

    expect(screen.queryByRole('status')).not.toBeInTheDocument();
  });

  it('shows the Ukrainian overview of the season it loads by show and season', async () => {
    overviews({ number: 2, overview: 'Ліна знаходить сліди на піску.', isUkrainian: true });
    renderDetail(TRACKS);

    expect(await screen.findByText('Ліна знаходить сліди на піску.')).toBeInTheDocument();
    expect(catalogApi.getSeasonOverviews).toHaveBeenCalledWith('quiet-shore', 1, expect.anything());
    expect(screen.getByRole('heading', { name: 'Сліди на піску' })).toHaveFocus();
    expect(screen.queryByText(/Українського опису ще нема/)).not.toBeInTheDocument();
  });

  it('labels an overview that is not in Ukrainian', async () => {
    overviews({ number: 2, overview: 'Lina finds footprints.', isUkrainian: false });
    renderDetail(TRACKS);

    expect(await screen.findByText('Lina finds footprints.')).toHaveAttribute('lang', 'en');
    expect(screen.getByText(/Українського опису ще нема/)).toBeInTheDocument();
  });

  it('covers the overview of an episode past the next one until the viewer asks', async () => {
    overviews({ number: 3, overview: 'Пором не приходить.', isUkrainian: true });
    renderDetail(LIGHTHOUSE, {
      watched: new Set(['e1']),
      summary: { watched: 1, aired: 3, next: TRACKS as never },
    });

    const reveal = await screen.findByRole('button', { name: 'Спойлер, показати' });
    expect(screen.getByText('Ви ще не дивились С1 Е2, тому опис сховали')).toBeInTheDocument();

    fireEvent.click(reveal);
    expect(screen.getByText('Пором не приходить.')).not.toHaveAttribute('aria-hidden');
  });

  it('marks the episode watched and moves to the neighbouring episodes', async () => {
    overviews();
    const { tracker, onOpen, onBack } = renderDetail(TRACKS);

    fireEvent.click(screen.getByRole('button', { name: 'Позначити переглянутою' }));
    expect(tracker.toggle).toHaveBeenCalledWith(TRACKS, true);

    fireEvent.click(screen.getByRole('button', { name: 'Наступна серія, С1 Е3: Маяк' }));
    expect(onOpen).toHaveBeenCalledWith(LIGHTHOUSE);
    fireEvent.click(screen.getByRole('button', { name: 'Попередня серія, С1 Е1: Повернення' }));
    expect(onOpen).toHaveBeenCalledWith(RETURN);

    fireEvent.click(screen.getByRole('button', { name: 'Сезон 1' }));
    expect(onBack).toHaveBeenCalled();
  });

  it('says the description failed to load instead of showing nothing', async () => {
    jest.mocked(catalogApi.getSeasonOverviews).mockRejectedValue(new Error('down'));
    renderDetail(TRACKS);

    expect(await screen.findByText(/Не вдалося завантажити опис/)).toBeInTheDocument();
  });

  it('shows the undo notice after marking several episodes at once', () => {
    overviews();
    renderDetail(TRACKS, {
      notice: { id: 1, message: 'Позначили 2 серії', undo: { episodeIds: [], watched: false } },
      holdNotice: jest.fn(),
    });

    expect(screen.getByRole('status')).toHaveTextContent('Позначили 2 серії');
  });

  it('offers no marking for an episode that has not aired', () => {
    overviews();
    renderDetail({ ...LIGHTHOUSE, airDate: '2026-12-05T20:00:00.000Z' });

    expect(
      screen.queryByRole('button', { name: 'Позначити переглянутою' }),
    ).not.toBeInTheDocument();
  });

  it('shows the source name under the episode name', () => {
    overviews();
    renderDetail({ ...TRACKS, originalTitle: 'Footprints in the Sand' });

    const original = screen.getByText('Footprints in the Sand');
    expect(original).toHaveAttribute('lang', 'en');
    expect(original).toHaveAttribute('translate', 'no');
  });

  it('shows a French source name to an English reader in French', () => {
    overviews();
    renderDetail(
      { ...TRACKS, originalTitle: 'Les Traces', originalTitleLanguage: 'fr' },
      {},
      'page',
      'en',
    );

    expect(screen.getByText('Les Traces')).toHaveAttribute('lang', 'fr');
  });

  it('hides a Cyrillic source name from an English reader', () => {
    overviews();
    renderDetail(
      { ...TRACKS, originalTitle: 'Следы на песке', originalTitleLanguage: 'ru' },
      {},
      'page',
      'en',
    );

    expect(screen.queryByText('Следы на песке')).not.toBeInTheDocument();
  });

  describe('fixing the texts of the episode', () => {
    afterEach(() => {
      jest.mocked(useAuth).mockReturnValue({ canModerate: false } as never);
    });

    const FIX = 'Виправити назву чи опис серії';
    const sourceText = (field: 'episode.title' | 'episode.overview', text: string) => ({
      field,
      text,
      sourceText: text,
      isOurs: false,
      canClear: false,
      maxLength: 300,
      changedBy: null,
    });

    it('is not offered to a viewer', () => {
      overviews();
      renderDetail(TRACKS);

      expect(screen.queryByRole('button', { name: FIX })).not.toBeInTheDocument();
    });

    it('shows an admin the new overview at once and takes it back', async () => {
      jest.mocked(useAuth).mockReturnValue({ canModerate: true } as never);
      overviews({ number: 2, overview: 'Lina finds footprints.', isUkrainian: false });
      jest.mocked(moderationApi.getFixContext).mockResolvedValue({
        anchor: { originalTitle: 'Tracks', titleIsUnique: true, airDay: null, seasonSize: 3 },
        texts: [
          sourceText('episode.title', 'Сліди на піску'),
          sourceText('episode.overview', 'Lina finds footprints.'),
        ],
        pictures: [],
        trailerCount: null,
        facts: [],
        usCertification: null,
      });
      jest.mocked(moderationApi.publish).mockResolvedValue({
        changes: [{ field: 'episode.overview', revisionId: 'change-1', seq: 1 }],
      });
      jest.mocked(moderationApi.revert).mockResolvedValue({} as never);
      renderDetail(TRACKS);
      await screen.findByText('Lina finds footprints.');

      fireEvent.click(screen.getByRole('button', { name: FIX }));
      fireEvent.change(await screen.findByRole('textbox', { name: 'Про що серія' }), {
        target: { value: 'Ліна знаходить сліди.' },
      });
      fireEvent.click(screen.getByRole('button', { name: 'Опублікувати' }));

      expect(await screen.findByText('Уже на сайті')).toBeInTheDocument();
      expect(screen.getByText('Ліна знаходить сліди.')).not.toHaveAttribute('lang');
      fireEvent.click(await screen.findByRole('button', { name: 'Повернути як було' }));

      expect(await screen.findByText('Lina finds footprints.')).toBeInTheDocument();
      await waitFor(() => expect(screen.queryByText('Уже на сайті')).not.toBeInTheDocument());
    });
  });
});
