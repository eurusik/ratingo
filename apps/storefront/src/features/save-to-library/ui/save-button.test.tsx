import { act, fireEvent, render, renderHook, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { I18nProvider as AriaI18nProvider, toggleButtonVariants } from '@heroui/react';
import { ToastProvider } from '@heroui/react/toast';
import { useAuth } from '@ratingo/web-core/auth';
import { useMediaStateStore } from '@/entities/library';
import { libraryApi, type UserMediaState, type ViewerMark } from '@/shared/api';
import { closeAuth, useAuthRequest } from '@/shared/auth';
import { I18nProvider, getDictionary } from '@/shared/i18n';
import type { HomeBlock } from '@/shared/lib';
import type { SaveButtonProps } from './save-button-parts';
import { SaveButton } from './save-button';

jest.mock('@ratingo/web-core/auth', () => ({ useAuth: jest.fn() }));
jest.mock('@/shared/api', () => ({
  libraryApi: {
    getSaveStatuses: jest.fn(),
    getViewerMarks: jest.fn(),
    save: jest.fn(),
    unsave: jest.fn(),
  },
}));

const ANDOR = { mediaItemId: 'andor-id', title: 'Андор', type: 'show', slug: 'andor' } as const;
const DUNE = { mediaItemId: 'dune-id', title: 'Дюна', type: 'movie', slug: 'dune' } as const;
const WATCHED_DUNE = '«Дюна» переглянуто. Відкрити меню';
const AGAIN_DUNE = 'Хочу подивитись ще раз «Дюна». Відкрити меню';
const SAVE_DUNE = 'Хочу подивитись «Дюна»';
const NOT_SAVED = { isForLater: false, isConsidering: false };
const FOR_LATER_ONLY = { isForLater: true, isConsidering: false };

class TestPointerEvent extends MouseEvent {
  pointerId = 1;
  pointerType = 'mouse';
  width = 1;
  height = 1;
}

class TouchPointerEvent extends TestPointerEvent {
  pointerType = 'touch';
}

function stubPointerEvents(PointerEvent: typeof TestPointerEvent) {
  Object.assign(window, { PointerEvent });
}

function signIn(isAuthenticated: boolean) {
  jest.mocked(useAuth).mockReturnValue({ isAuthenticated } as ReturnType<typeof useAuth>);
}

function RatingControls() {
  const mediaStates = useMediaStateStore();
  const rated = { rating: 80, state: 'completed' } as UserMediaState;
  return (
    <>
      <button type="button" onClick={() => mediaStates.write('dune-id', rated)}>
        rate
      </button>
      <button type="button" onClick={() => mediaStates.write('dune-id', null)}>
        forget
      </button>
    </>
  );
}

function renderSaveButton(media: SaveButtonProps['media'], origin?: HomeBlock) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false, staleTime: 60_000 }, mutations: { retry: false } },
  });
  render(
    <QueryClientProvider client={queryClient}>
      <AriaI18nProvider locale="uk">
        <I18nProvider locale="uk" dictionary={getDictionary('uk')}>
          <SaveButton media={media} origin={origin} />
          <RatingControls />
          <ToastProvider />
        </I18nProvider>
      </AriaI18nProvider>
    </QueryClientProvider>,
  );
}

function renderButton(origin?: HomeBlock) {
  renderSaveButton(ANDOR, origin);
  return screen.getByRole('button', { name: 'Хочу подивитись «Андор»' });
}

describe('SaveButton', () => {
  let server = NOT_SAVED;
  let hasFakeTimers = false;

  function useFakeTimers() {
    hasFakeTimers = true;
    jest.useFakeTimers();
  }

  beforeEach(() => {
    server = NOT_SAVED;
    jest
      .mocked(libraryApi.getSaveStatuses)
      .mockImplementation(async () => ({ 'andor-id': server }));
    jest.mocked(libraryApi.save).mockImplementation(async (_id, list) => {
      server = { ...server, [list === 'for_later' ? 'isForLater' : 'isConsidering']: true };
      return server;
    });
    jest.mocked(libraryApi.unsave).mockImplementation(async (_id, list) => {
      server = { ...server, [list === 'for_later' ? 'isForLater' : 'isConsidering']: false };
      return server;
    });
  });

  afterEach(() => {
    act(() => closeAuth());
    if (hasFakeTimers) act(() => jest.runOnlyPendingTimers());
    hasFakeTimers = false;
    jest.clearAllMocks();
    jest.useRealTimers();
    Reflect.deleteProperty(window, 'PointerEvent');
  });

  it('saves at once, shows the check and offers to undo', async () => {
    signIn(true);
    const button = renderButton();
    await waitFor(() => expect(libraryApi.getSaveStatuses).toHaveBeenCalled());

    fireEvent.click(button);

    await waitFor(() => expect(button).toHaveAttribute('aria-pressed', 'true'));
    expect(await screen.findByText('«Андор» додано до «Хочу подивитись»')).toBeInTheDocument();
    await waitFor(() => expect(libraryApi.save).toHaveBeenCalledWith('andor-id', 'for_later'));

    fireEvent.click(screen.getByRole('button', { name: 'Скасувати' }));

    await waitFor(() => expect(libraryApi.unsave).toHaveBeenCalledWith('andor-id', 'for_later'));
    await waitFor(() => expect(button).toHaveAttribute('aria-pressed', 'false'));
    expect(server).toEqual(NOT_SAVED);
  });

  it('reports which home rail the title was saved from', async () => {
    signIn(true);
    const gtag = jest.fn();
    window.gtag = gtag;
    const button = renderButton('home_upcoming');
    await waitFor(() => expect(libraryApi.getSaveStatuses).toHaveBeenCalled());

    fireEvent.click(button);

    await waitFor(() =>
      expect(gtag).toHaveBeenCalledWith('event', 'save_to_library', {
        action: 'save',
        list: 'for_later',
        origin: 'home_upcoming',
      }),
    );
    delete window.gtag;
  });

  it('undo keeps a list the title was already in before a guest saved it', async () => {
    signIn(false);
    server = { isForLater: false, isConsidering: true };
    const { result } = renderHook(() => useAuthRequest());
    const button = renderButton();

    fireEvent.click(button);
    signIn(true);
    act(() => result.current?.onSignedIn?.());
    await waitFor(() => expect(libraryApi.getSaveStatuses).toHaveBeenCalled());

    fireEvent.click(await screen.findByRole('button', { name: 'Скасувати' }));

    await waitFor(() => expect(libraryApi.getSaveStatuses).toHaveBeenCalledTimes(2));
    expect(server).toEqual({ isForLater: false, isConsidering: true });
    expect(libraryApi.save).not.toHaveBeenCalled();
    expect(libraryApi.unsave).not.toHaveBeenCalled();
  });

  it('settles on the last of several quick taps', async () => {
    signIn(true);
    const button = renderButton();
    await waitFor(() => expect(libraryApi.getSaveStatuses).toHaveBeenCalled());

    fireEvent.click(button);
    fireEvent.click(button);
    fireEvent.click(button);

    await waitFor(() => expect(server).toEqual(FOR_LATER_ONLY));
    await waitFor(() => expect(button).toHaveAttribute('aria-pressed', 'true'));
    expect(screen.getAllByRole('button', { name: 'Скасувати' })).toHaveLength(1);
  });

  it('removes a saved title from every list it is in', async () => {
    signIn(true);
    server = { isForLater: true, isConsidering: true };
    const button = renderButton();
    await waitFor(() => expect(button).toHaveAttribute('aria-pressed', 'true'));

    fireEvent.click(button);

    await waitFor(() => expect(button).toHaveAttribute('aria-pressed', 'false'));
    expect(await screen.findByText('«Андор» видалено з «Хочу подивитись»')).toBeInTheDocument();
    await waitFor(() => expect(libraryApi.unsave).toHaveBeenCalledTimes(2));
    expect(jest.mocked(libraryApi.unsave).mock.calls.map(([, list]) => list)).toEqual([
      'for_later',
      'considering',
    ]);
  });

  it('rolls back and explains when the save fails', async () => {
    signIn(true);
    jest.spyOn(console, 'error').mockImplementation(() => {});
    jest.mocked(libraryApi.save).mockRejectedValueOnce(new Error('offline'));
    const button = renderButton();
    await waitFor(() => expect(libraryApi.getSaveStatuses).toHaveBeenCalled());

    fireEvent.click(button);

    expect(
      await screen.findByText('Не вдалося оновити «Хочу подивитись». Спробуйте ще раз.'),
    ).toBeInTheDocument();
    await waitFor(() => expect(button).toHaveAttribute('aria-pressed', 'false'));
  });

  it('asks a guest to sign in and saves once signed in', async () => {
    signIn(false);
    const { result } = renderHook(() => useAuthRequest());
    const button = renderButton();

    fireEvent.click(button);

    expect(button).toHaveAttribute('aria-pressed', 'false');
    expect(result.current).toMatchObject({
      intent: { kind: 'save', title: 'Андор', mediaItemId: 'andor-id' },
    });
    expect(libraryApi.getSaveStatuses).not.toHaveBeenCalled();

    act(() => result.current?.onSignedIn?.());
    await waitFor(() => expect(libraryApi.save).toHaveBeenCalledWith('andor-id', 'for_later'));
  });

  it('opens Хочу подивитись / Відкрити / Поділитися from the keyboard long-press shortcut', async () => {
    signIn(true);
    const writeText = jest.fn().mockResolvedValue(undefined);
    Object.assign(navigator, { clipboard: { writeText } });
    const button = renderButton();

    fireEvent.keyDown(button, { key: 'ArrowDown', altKey: true });

    const menu = await screen.findByRole('menu');
    expect(
      Array.from(menu.querySelectorAll('[role="menuitem"]'), (item) => item.textContent),
    ).toEqual(['Хочу подивитись', 'Відкрити', 'Поділитися']);
    expect(screen.getByRole('menuitem', { name: 'Відкрити' })).toHaveAttribute(
      'href',
      '/shows/andor',
    );

    fireEvent.click(screen.getByRole('menuitem', { name: 'Поділитися' }));

    await waitFor(() => expect(writeText).toHaveBeenCalledWith('http://localhost/shows/andor'));
    expect(await screen.findByText('Посилання скопійовано')).toBeInTheDocument();
  });

  it('opens the menu on a long press', async () => {
    stubPointerEvents(TouchPointerEvent);
    useFakeTimers();
    signIn(true);
    const button = renderButton();

    fireEvent(button, new TouchPointerEvent('pointerdown', { bubbles: true, button: 0 }));
    act(() => jest.advanceTimersByTime(600));
    fireEvent(button, new TouchPointerEvent('pointerup', { bubbles: true, button: 0 }));
    fireEvent.click(button);

    expect(await screen.findByRole('menu')).toBeInTheDocument();
    expect(libraryApi.save).not.toHaveBeenCalled();
  });

  it('swaps in the menu button on mouse hover and keeps the saved state', async () => {
    signIn(true);
    server = FOR_LATER_ONLY;
    const button = renderButton();
    await waitFor(() => expect(button).toHaveAttribute('aria-pressed', 'true'));

    fireEvent(button, new TestPointerEvent('pointerover', { bubbles: true }));

    await waitFor(() => expect(button).not.toBeInTheDocument());
    const menuButton = screen.getByRole('button', { name: 'Хочу подивитись «Андор»' });
    expect(menuButton).toHaveAttribute('aria-pressed', 'true');
    expect(menuButton).toHaveAccessibleDescription(
      'Довго або звичайно натисніть комбінацію клавіш Alt і стрілка вниз, щоб відкрити меню',
    );
  });

  it('keeps keyboard focus on the button when the menu button takes over', async () => {
    signIn(true);
    const button = renderButton();

    act(() => button.focus());

    await waitFor(() => expect(button).not.toBeInTheDocument());
    await waitFor(() =>
      expect(screen.getByRole('button', { name: 'Хочу подивитись «Андор»' })).toHaveFocus(),
    );
  });

  it('leaves focus where the user moved it while the menu button was loading', async () => {
    signIn(true);
    const button = renderButton();
    const elsewhere = document.createElement('button');
    document.body.append(elsewhere);

    try {
      act(() => {
        button.focus();
        elsewhere.focus();
      });

      await waitFor(() => expect(button).not.toBeInTheDocument());
      expect(elsewhere).toHaveFocus();
    } finally {
      elsewhere.remove();
    }
  });

  it('wears the same HeroUI toggle classes as the menu button', () => {
    signIn(true);

    expect(renderButton().className).toContain(toggleButtonVariants({ isIconOnly: true }));
  });

  it('describes the long-press menu before the menu button loads', () => {
    signIn(true);

    expect(renderButton()).toHaveAccessibleDescription(
      'Довго або звичайно натисніть комбінацію клавіш Alt і стрілка вниз, щоб відкрити меню',
    );
  });

  it('saves on a tap when the phone focuses the button after the finger lifts', async () => {
    stubPointerEvents(TouchPointerEvent);
    signIn(true);
    const button = renderButton();
    await waitFor(() => expect(libraryApi.getSaveStatuses).toHaveBeenCalled());

    fireEvent.pointerDown(button, { button: 0 });
    fireEvent.pointerUp(button, { button: 0 });
    fireEvent.pointerLeave(button);
    act(() => button.focus());
    fireEvent.click(button);

    await waitFor(() => expect(libraryApi.save).toHaveBeenCalledWith('andor-id', 'for_later'));
    expect(button).toBeInTheDocument();
  });

  it('waits for a press to finish before swapping in the menu button, so the click still saves', async () => {
    stubPointerEvents(TestPointerEvent);
    signIn(true);
    const button = renderButton();
    await waitFor(() => expect(libraryApi.getSaveStatuses).toHaveBeenCalled());

    fireEvent(button, new TestPointerEvent('pointerover', { bubbles: true }));
    fireEvent.pointerDown(button, { button: 0 });
    await act(() => import('./save-menu-button'));
    expect(button).toBeInTheDocument();
    fireEvent.pointerUp(button, { button: 0 });
    fireEvent.click(button);

    await waitFor(() => expect(libraryApi.save).toHaveBeenCalledWith('andor-id', 'for_later'));
    await waitFor(() => expect(button).not.toBeInTheDocument());
  });

  it('leaves the right mouse button to the browser context menu', () => {
    stubPointerEvents(TestPointerEvent);
    useFakeTimers();
    signIn(true);
    const button = renderButton();

    fireEvent.pointerDown(button, { button: 2 });
    act(() => jest.advanceTimersByTime(600));
    const contextMenuAllowed = fireEvent.contextMenu(button);

    expect(contextMenuAllowed).toBe(true);
    expect(screen.queryByRole('menu')).not.toBeInTheDocument();
  });

  it('still opens the menu when a hover follows the keyboard shortcut', async () => {
    signIn(true);
    const button = renderButton();

    fireEvent.keyDown(button, { key: 'ArrowDown', altKey: true });
    fireEvent(button, new TestPointerEvent('pointerover', { bubbles: true }));

    expect(await screen.findByRole('menu')).toBeInTheDocument();
  });

  it('announces a menu popup the same way before and after the swap', async () => {
    signIn(true);
    const button = renderButton();
    const popupAttributes = (element: HTMLElement) => [
      element.getAttribute('aria-haspopup'),
      element.getAttribute('aria-expanded'),
    ];
    const instantAttributes = popupAttributes(button);

    fireEvent(button, new TestPointerEvent('pointerover', { bubbles: true }));
    await waitFor(() => expect(button).not.toBeInTheDocument());

    expect(
      popupAttributes(screen.getByRole('button', { name: 'Хочу подивитись «Андор»' })),
    ).toEqual(instantAttributes);
  });

  it('never removes a title the server already has when its status has not loaded yet', async () => {
    signIn(true);
    server = FOR_LATER_ONLY;
    let calls = 0;
    jest.mocked(libraryApi.getSaveStatuses).mockImplementation(() => {
      calls += 1;
      return calls === 1 ? new Promise(() => {}) : Promise.resolve({ 'andor-id': server });
    });
    const button = renderButton();

    fireEvent.click(button);

    await waitFor(() => expect(calls).toBe(2));
    await waitFor(() => expect(button).toHaveAttribute('aria-pressed', 'true'));
    expect(libraryApi.unsave).not.toHaveBeenCalled();
    expect(server).toEqual(FOR_LATER_ONLY);
  });

  it('undo pressed while the save is still in flight ends unsaved', async () => {
    signIn(true);
    let finishSave: () => void = () => {};
    jest.mocked(libraryApi.save).mockImplementation(
      (_id, list) =>
        new Promise((resolve) => {
          finishSave = () => {
            server = { ...server, [list === 'for_later' ? 'isForLater' : 'isConsidering']: true };
            resolve(server);
          };
        }),
    );
    const button = renderButton();
    await waitFor(() => expect(libraryApi.getSaveStatuses).toHaveBeenCalled());

    fireEvent.click(button);
    fireEvent.click(await screen.findByRole('button', { name: 'Скасувати' }));
    await waitFor(() => expect(libraryApi.save).toHaveBeenCalled());
    act(() => finishSave());

    await waitFor(() => expect(server).toEqual(NOT_SAVED));
    await waitFor(() => expect(button).toHaveAttribute('aria-pressed', 'false'));
  });

  it('takes the undo offer away when the change fails', async () => {
    signIn(true);
    jest.spyOn(console, 'error').mockImplementation(() => {});
    jest.mocked(libraryApi.save).mockRejectedValueOnce(new Error('offline'));
    const button = renderButton();
    await waitFor(() => expect(libraryApi.getSaveStatuses).toHaveBeenCalled());

    fireEvent.click(button);

    expect(
      await screen.findByText('Не вдалося оновити «Хочу подивитись». Спробуйте ще раз.'),
    ).toBeInTheDocument();
    await waitFor(() =>
      expect(screen.queryByRole('button', { name: 'Скасувати' })).not.toBeInTheDocument(),
    );
  });

  describe('for a title the viewer has a history with', () => {
    function answerWith(seen: Omit<ViewerMark, 'rewatch'>) {
      const markOf = (id: string) => [id, { ...seen, rewatch: null }];
      jest
        .mocked(libraryApi.getViewerMarks)
        .mockImplementation(async (ids) => Object.fromEntries(ids.map(markOf)));
      jest
        .mocked(libraryApi.getSaveStatuses)
        .mockImplementation(async (ids) => Object.fromEntries(ids.map((id) => [id, server])));
    }

    async function menuLabels() {
      await screen.findByRole('menu');
      return screen.getAllByRole('menuitem').map((item) => item.textContent);
    }

    beforeEach(() => signIn(true));

    it.each<[string, Omit<ViewerMark, 'rewatch'>]>([
      ['rated', { rating: 80, state: 'completed' }],
      ['completed without a rating', { rating: null, state: 'completed' }],
      ['rated while still planned', { rating: 80, state: 'planned' }],
    ])('says it is watched instead of offering to save when it is %s', async (_case, mark) => {
      answerWith(mark);
      renderSaveButton(DUNE);

      expect(await screen.findByRole('button', { name: WATCHED_DUNE })).toBeInTheDocument();
      expect(screen.queryByRole('button', { name: SAVE_DUNE })).not.toBeInTheDocument();
    });

    it('keeps the plus for a movie that is not watched', async () => {
      answerWith({ rating: null, state: null });
      renderSaveButton(DUNE);
      await waitFor(() => expect(libraryApi.getViewerMarks).toHaveBeenCalledWith(['dune-id']));

      expect(screen.getByRole('button', { name: SAVE_DUNE })).toBeInTheDocument();
    });

    it('shows that a watched movie is saved to watch again and lets go of it from the menu', async () => {
      answerWith({ rating: 80, state: 'completed' });
      server = FOR_LATER_ONLY;
      renderSaveButton(DUNE);

      const button = await screen.findByRole('button', { name: AGAIN_DUNE });
      expect(button).toHaveAttribute('aria-pressed', 'true');

      fireEvent.click(button);
      expect(await menuLabels()).toEqual([
        'Переглянуто ще раз',
        'Видалити з «Хочу подивитись»',
        'Відкрити',
        'Поділитися',
      ]);
      expect(libraryApi.unsave).not.toHaveBeenCalled();

      fireEvent.click(screen.getByRole('menuitem', { name: 'Видалити з «Хочу подивитись»' }));
      await waitFor(() => expect(libraryApi.unsave).toHaveBeenCalledWith('dune-id', 'for_later'));
    });

    it('opens the menu on a tap and saves to watch again only from there', async () => {
      answerWith({ rating: 80, state: 'completed' });
      renderSaveButton(DUNE);

      fireEvent.click(await screen.findByRole('button', { name: WATCHED_DUNE }));
      const save = await screen.findByRole('menuitem', { name: 'Хочу подивитись ще раз' });
      expect(libraryApi.save).not.toHaveBeenCalled();

      fireEvent.click(save);
      await waitFor(() => expect(libraryApi.save).toHaveBeenCalledWith('dune-id', 'for_later'));
    });

    it('opens the menu on a click after the hover swap', async () => {
      answerWith({ rating: 80, state: 'completed' });
      renderSaveButton(DUNE);
      const instant = await screen.findByRole('button', { name: WATCHED_DUNE });
      fireEvent(instant, new TestPointerEvent('pointerover', { bubbles: true }));
      await waitFor(() => expect(instant).not.toBeInTheDocument());

      fireEvent.click(screen.getByRole('button', { name: WATCHED_DUNE }));

      expect(await screen.findByRole('menu')).toBeInTheDocument();
      expect(libraryApi.save).not.toHaveBeenCalled();
    });

    it('follows a rating given or taken back elsewhere on the page', async () => {
      answerWith({ rating: null, state: null });
      renderSaveButton(DUNE);
      await waitFor(() => expect(libraryApi.getViewerMarks).toHaveBeenCalled());

      fireEvent.click(screen.getByRole('button', { name: 'rate' }));
      expect(await screen.findByRole('button', { name: WATCHED_DUNE })).toBeInTheDocument();

      fireEvent.click(screen.getByRole('button', { name: 'forget' }));
      expect(await screen.findByRole('button', { name: SAVE_DUNE })).toBeInTheDocument();
    });

    it('never asks for the mark of a guest', () => {
      signIn(false);
      renderSaveButton(DUNE);

      expect(screen.getByRole('button', { name: SAVE_DUNE })).toBeInTheDocument();
      expect(libraryApi.getViewerMarks).not.toHaveBeenCalled();
    });

    it.each(['completed', 'caught_up'] as const)('shows the eye on a %s show', async (state) => {
      answerWith({ rating: null, state });
      renderSaveButton(ANDOR);

      expect(
        await screen.findByRole('button', { name: '«Андор» переглянуто. Відкрити меню' }),
      ).toHaveAttribute('aria-pressed', 'false');
    });

    it.each([
      ['saved', FOR_LATER_ONLY, ['Видалити з «Хочу подивитись»', 'Відкрити', 'Поділитися']],
      ['not saved', NOT_SAVED, ['Відкрити', 'Поділитися']],
    ])('says a show is being watched when it is %s', async (_case, status, labels) => {
      answerWith({ rating: 80, state: 'watching' });
      server = status;
      renderSaveButton(ANDOR);

      const button = await screen.findByRole('button', { name: 'Дивлюсь «Андор». Відкрити меню' });
      expect(button).toHaveAttribute('aria-pressed', 'false');

      fireEvent.click(button);
      expect(await menuLabels()).toEqual(labels);
      expect(libraryApi.save).not.toHaveBeenCalled();
    });

    it.each(['paused', 'dropped', 'planned', null] as const)(
      'keeps the plus on a rated show in the %s state',
      async (state) => {
        answerWith({ rating: 80, state });
        renderSaveButton(ANDOR);
        await waitFor(() => expect(libraryApi.getViewerMarks).toHaveBeenCalledWith(['andor-id']));

        expect(screen.getByRole('button', { name: 'Хочу подивитись «Андор»' })).toBeInTheDocument();
      },
    );
  });
});
