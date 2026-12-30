import { useSyncExternalStore as mockUseStore } from 'react';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ToastProvider, toast } from '@heroui/react/toast';
import { I18nProvider, getDictionary } from '@/shared/i18n';
import type { PublishedFix } from './fix-target';
import { useUndoToast } from './use-undo-toast';

const mockPage = { path: '/movies/matrix', listeners: new Set<() => void>() };
const mockSubscribe = (listener: () => void) => {
  mockPage.listeners.add(listener);
  return () => {
    mockPage.listeners.delete(listener);
  };
};
jest.mock('next/navigation', () => ({
  usePathname: function usePathname() {
    return mockUseStore(mockSubscribe, () => mockPage.path);
  },
  useRouter: () => ({ push: jest.fn(), replace: jest.fn() }),
}));

jest.mock('@ratingo/web-core/auth', () => ({ useAuth: () => ({ user: { id: 'nadia' } }) }));

const TITLE: PublishedFix = {
  field: 'media.title',
  revisionId: 'change-1',
  seq: 7,
  valueBefore: 'Матрица',
  valueAfter: 'Матриця',
};

describe('the notice after a change is published', () => {
  const onFixMore = jest.fn();

  function Publish({ isFirstEver, canFixMore }: { isFirstEver: boolean; canFixMore: boolean }) {
    const offerUndo = useUndoToast({ mediaItemId: 'movie' });
    const offer = { isFirstEver, onFixMore: canFixMore ? onFixMore : undefined };
    return <button onClick={() => offerUndo([TITLE], offer)}>Готово</button>;
  }

  const publish = ({ isFirstEver = false, canFixMore = true } = {}) => {
    render(
      <QueryClientProvider client={new QueryClient()}>
        <I18nProvider locale="uk" dictionary={getDictionary('uk')}>
          <Publish isFirstEver={isFirstEver} canFixMore={canFixMore} />
        </I18nProvider>
        <ToastProvider />
      </QueryClientProvider>,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Готово' }));
  };

  beforeEach(() => {
    mockPage.path = '/movies/matrix';
  });

  afterEach(() => {
    act(() => toast.clear());
    jest.clearAllMocks();
  });

  it('leads to the next fix and gets out of the way', async () => {
    publish();
    fireEvent.click(await screen.findByRole('button', { name: 'Виправити ще' }));

    expect(onFixMore).toHaveBeenCalledTimes(1);
    await waitFor(() => expect(screen.queryByText('Уже на сайті')).not.toBeInTheDocument());
  });

  it('keeps the welcome of the very first fix next to it', async () => {
    publish({ isFirstEver: true });

    expect(await screen.findByText('Перша правка на сайті')).toBeInTheDocument();
    expect(
      screen.getByText(getDictionary('uk').fixText.first.text, { exact: false }),
    ).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Виправити ще' })).toBeInTheDocument();
  });

  it('offers only to take the change back where nothing else can be opened', async () => {
    publish({ canFixMore: false });

    expect(await screen.findByRole('button', { name: 'Повернути як було' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Виправити ще' })).not.toBeInTheDocument();
  });

  it('leads nowhere once the person left the page of the title', async () => {
    publish();
    await screen.findByRole('button', { name: 'Виправити ще' });
    act(() => {
      mockPage.path = '/calendar';
      mockPage.listeners.forEach((notify) => notify());
    });

    expect(screen.queryByRole('button', { name: 'Виправити ще' })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Повернути як було' })).toBeInTheDocument();
  });
});
