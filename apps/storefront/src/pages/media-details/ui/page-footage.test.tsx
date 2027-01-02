import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { useAuth } from '@ratingo/web-core/auth';
import { catalogApi, type TitleStill } from '@/shared/api';
import { I18nProvider, getDictionary } from '@/shared/i18n';
import type { Trailer } from '../model/trailers';
import { PageFootage } from './page-footage';

jest.mock('next/navigation', () => ({
  usePathname: () => '/movies/matrix',
  useRouter: () => ({ push: jest.fn(), replace: jest.fn() }),
}));
jest.mock('@ratingo/web-core/auth', () => ({ useAuth: jest.fn() }));
jest.mock('@/shared/api', () => ({
  ...jest.requireActual('@/shared/api'),
  catalogApi: { getStills: jest.fn() },
}));

const TRAILER: Trailer = { key: 'a', title: 'Трейлер', language: 'uk' };
const stillsUpTo = (count: number): TitleStill[] =>
  Array.from({ length: count }, (_, index) => ({
    path: `/still-${index + 1}.jpg`,
    width: 3840,
    height: 2160,
    episode: null,
  }));

interface OpenedPage {
  trailers?: Trailer[];
  shown?: number;
  total?: number;
  stills?: TitleStill[];
}

function open({
  trailers = [TRAILER],
  shown = 3,
  total = shown,
  stills = stillsUpTo(shown),
}: OpenedPage = {}) {
  render(
    <QueryClientProvider
      client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
    >
      <I18nProvider locale="uk" dictionary={getDictionary('uk')}>
        <PageFootage
          mediaItemId="movie"
          type="movie"
          slug="matrix"
          title="Матриця"
          pageTrailers={trailers}
          stills={{ total, items: stills }}
        />
      </I18nProvider>
    </QueryClientProvider>,
  );
}

const press = (name: string | RegExp) => fireEvent.click(screen.getByRole('button', { name }));
const viewer = () => screen.findByRole('dialog', { name: 'Кадри: Матриця' });

describe('the trailers and stills of a title', () => {
  beforeEach(() => {
    jest.mocked(useAuth).mockReturnValue({ canModerate: false } as ReturnType<typeof useAuth>);
  });

  afterEach(() => jest.clearAllMocks());

  it('starts with the trailers and switches to the stills', () => {
    open();
    expect(screen.getByRole('button', { name: 'Трейлери' })).toHaveAttribute(
      'aria-current',
      'true',
    );
    expect(screen.queryByRole('button', { name: 'Відкрити кадр 1' })).not.toBeInTheDocument();

    press('Кадри');

    expect(screen.getByRole('button', { name: 'Відкрити кадр 1' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^Дивитись/ })).not.toBeInTheDocument();
  });

  it('shows a plain heading when there is only one kind', () => {
    open({ trailers: [] });
    expect(screen.getByRole('heading', { name: 'Кадри' })).toBeInTheDocument();
    expect(screen.queryByRole('navigation')).not.toBeInTheDocument();
  });

  it('has no section without trailers and stills', () => {
    open({ trailers: [], shown: 0 });
    expect(screen.queryByRole('region')).not.toBeInTheDocument();
    expect(screen.queryByRole('heading')).not.toBeInTheDocument();
  });

  it('offers all stills only when the page does not show them already', () => {
    open({ trailers: [], shown: 12 });
    expect(screen.queryByRole('button', { name: /^Усі/ })).not.toBeInTheDocument();
  });

  it('opens a still over the page and closes it', async () => {
    open({ trailers: [] });
    press('Відкрити кадр 2');

    const opened = within(await viewer());
    expect(opened.getByText('2 з 3')).toBeInTheDocument();
    expect(catalogApi.getStills).not.toHaveBeenCalled();

    fireEvent.click(opened.getByRole('button', { name: 'Закрити' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  });

  it('says which episode a still is from, only when it is known', async () => {
    const [first, second] = stillsUpTo(2);
    const stills = [{ ...first, episode: { seasonNumber: 2, number: 5 } }, second];
    open({ stills, total: 2 });
    press('Кадри');
    press('Відкрити кадр 1');
    expect(await within(await viewer()).findByText('· С2 Е5')).toBeInTheDocument();
    cleanup();

    open({ stills, total: 2 });
    press('Кадри');
    press('Відкрити кадр 2');
    expect(await within(await viewer()).findByText('2 з 2')).toBeInTheDocument();
    expect(within(await viewer()).queryByText(/С2 Е5/)).not.toBeInTheDocument();
  });

  it('takes the shape of a still without sizes from the picture itself', async () => {
    const [first] = stillsUpTo(1);
    open({ stills: [{ ...first, width: null, height: null }], total: 1 });
    press('Кадри');
    press('Відкрити кадр 1');
    const slide = await within(await viewer()).findByRole('listitem');
    expect(slide.style.getPropertyValue('--still-ratio')).toBe(String(16 / 9));

    const preview = within(slide).getByRole('img');
    Object.defineProperties(preview, {
      naturalWidth: { value: 1440 },
      naturalHeight: { value: 1080 },
    });
    fireEvent.load(preview);
    expect(slide.style.getPropertyValue('--still-ratio')).toBe(String(4 / 3));
  });

  it('keeps the still on the page until the viewer can draw it', async () => {
    let finishDecoding = () => {};
    const decoded = new Promise<void>((resolve) => {
      finishDecoding = resolve;
    });
    HTMLImageElement.prototype.decode = () => decoded;
    try {
      open({ trailers: [] });
      const thumb = screen.getByRole('button', { name: 'Відкрити кадр 2' });
      fireEvent.click(thumb);
      await screen.findByText('2 з 3');

      expect(thumb.firstElementChild).toBeVisible();
      await act(async () => finishDecoding());
      expect(thumb.firstElementChild).not.toBeVisible();
    } finally {
      Reflect.deleteProperty(HTMLImageElement.prototype, 'decode');
    }
  });

  it('loads the rest of the stills for the viewer and keeps the opened one', async () => {
    jest.mocked(catalogApi.getStills).mockResolvedValue({ total: 20, items: stillsUpTo(20) });
    open({ trailers: [], shown: 12, total: 21 });
    press('Відкрити кадр 12');

    const opened = within(await viewer());
    expect(await opened.findByText('12 з 20')).toBeInTheDocument();
    expect(catalogApi.getStills).toHaveBeenCalledWith('movie', 'matrix', expect.anything());
  });

  it('keeps the first stills and offers a retry when the rest did not load', async () => {
    jest.mocked(catalogApi.getStills).mockRejectedValueOnce(new Error('offline'));
    open({ trailers: [], shown: 12, total: 20 });
    press('Усі 20 кадрів');

    const grid = within(await screen.findByRole('dialog'));
    expect(await grid.findByText('Не вдалося завантажити кадри')).toBeInTheDocument();
    expect(grid.getAllByRole('button', { name: /^Відкрити кадр/ })).toHaveLength(12);

    jest.mocked(catalogApi.getStills).mockResolvedValue({ total: 20, items: stillsUpTo(20) });
    fireEvent.click(grid.getByRole('button', { name: 'Спробувати ще раз' }));
    await waitFor(() =>
      expect(grid.getAllByRole('button', { name: /^Відкрити кадр/ })).toHaveLength(20),
    );
  });

  it('says that a still did not load and tries it again', async () => {
    open({ trailers: [], shown: 1 });
    press('Відкрити кадр 1');
    const opened = await viewer();
    opened.querySelectorAll('img').forEach((image) => fireEvent.error(image));

    expect(within(opened).getByText('Кадр не завантажився')).toBeInTheDocument();
    fireEvent.click(within(opened).getByRole('button', { name: 'Спробувати ще раз' }));
    expect(within(opened).queryByText('Кадр не завантажився')).not.toBeInTheDocument();
    expect(opened.querySelectorAll('img').length).toBeGreaterThan(0);
  });
});
