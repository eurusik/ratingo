import { fireEvent, render, screen } from '@testing-library/react';
import { I18nProvider, getDictionary } from '@/shared/i18n';
import { ROW_STILL_HEIGHT_PX } from '@/shared/ui';
import type { Episode } from '../model/season';
import { EPISODE_ROW_HEIGHT_PX, ROW_PADDING_Y } from '../model/episode-row-layout';
import { EpisodeRow } from './episode-row';

const EPISODE: Episode = {
  id: 'e3',
  seasonNumber: 1,
  number: 3,
  title: 'Reckoning',
  airDate: '2022-09-21',
  runtimeMinutes: 40,
};

const TAILWIND_SPACING_PX = 4;

const MARK = 'Переглянуто, С1 · Е3: Reckoning';
const PICK = 'С1 · Е3: Reckoning';
const OPEN = 'Опис серії С1 · Е3: Reckoning';

function renderRow(props: Partial<Parameters<typeof EpisodeRow>[0]>, locale: 'uk' | 'en' = 'uk') {
  return render(
    <I18nProvider locale={locale} dictionary={getDictionary(locale)}>
      <ul>
        <EpisodeRow episode={EPISODE} isAired {...props} />
      </ul>
    </I18nProvider>,
  );
}

describe('EpisodeRow', () => {
  it('marks an aired episode only from the check', () => {
    const onWatchedChange = jest.fn();
    const onOpen = jest.fn();
    renderRow({ onWatchedChange, onOpen });

    const check = screen.getByRole('button', { name: MARK });
    expect(check).toHaveAttribute('aria-pressed', 'false');

    fireEvent.click(check);
    expect(onWatchedChange).toHaveBeenCalledWith(EPISODE, true);
    expect(onOpen).not.toHaveBeenCalled();
  });

  it('unmarks a watched episode', () => {
    const onWatchedChange = jest.fn();
    renderRow({ isWatched: true, onWatchedChange, onOpen: jest.fn() });

    const check = screen.getByRole('button', { name: MARK });
    expect(check).toHaveAttribute('aria-pressed', 'true');
    fireEvent.click(check);
    expect(onWatchedChange).toHaveBeenCalledWith(EPISODE, false);
  });

  it('opens the episode from the rest of the row without marking it', () => {
    const onOpen = jest.fn();
    const onWatchedChange = jest.fn();
    renderRow({ onOpen, onWatchedChange });

    const row = screen.getByRole('button', { name: OPEN });
    expect(row).toHaveTextContent('Reckoning');
    fireEvent.click(row);
    expect(onOpen).toHaveBeenCalledWith(EPISODE);
    expect(onWatchedChange).not.toHaveBeenCalled();
  });

  it('puts the episode before the check in tab order and presses both from the keyboard', () => {
    const onOpen = jest.fn();
    const onWatchedChange = jest.fn();
    renderRow({ onOpen, onWatchedChange });

    const [first, second] = screen.getAllByRole('button');
    expect(first).toHaveAccessibleName(OPEN);
    expect(second).toHaveAccessibleName(MARK);

    fireEvent.keyDown(first, { key: 'Enter' });
    fireEvent.keyUp(first, { key: 'Enter' });
    expect(onOpen).toHaveBeenCalledWith(EPISODE);

    fireEvent.keyDown(second, { key: ' ' });
    fireEvent.keyUp(second, { key: ' ' });
    expect(onWatchedChange).toHaveBeenCalledWith(EPISODE, true);
  });

  it('opens the episode menu on right click of the row instead of opening or marking', () => {
    const onMenu = jest.fn();
    const onOpen = jest.fn();
    const onWatchedChange = jest.fn();
    renderRow({ onMenu, onOpen, onWatchedChange });

    const row = screen.getByRole('button', { name: OPEN });
    fireEvent.contextMenu(row);
    expect(onMenu).toHaveBeenCalledWith(EPISODE, row);
    expect(onOpen).not.toHaveBeenCalled();
    expect(onWatchedChange).not.toHaveBeenCalled();
  });

  it('leaves a touch context menu to the long press so the menu opens once', () => {
    const onMenu = jest.fn();
    renderRow({ onMenu, onOpen: jest.fn(), onWatchedChange: jest.fn() });

    const contextMenu = new MouseEvent('contextmenu', { bubbles: true, cancelable: true });
    Object.defineProperty(contextMenu, 'pointerType', { value: 'touch' });
    fireEvent(screen.getByRole('button', { name: OPEN }), contextMenu);

    expect(onMenu).not.toHaveBeenCalled();
    expect(contextMenu.defaultPrevented).toBe(true);
  });

  it('keeps the browser menu when the row has no episode menu', () => {
    renderRow({ onOpen: jest.fn(), onWatchedChange: jest.fn() });

    const event = fireEvent.contextMenu(screen.getByRole('button', { name: OPEN }));
    expect(event).toBe(true);
  });

  it('signals intent to open on hover and focus so the description can load early', () => {
    const onOpenIntent = jest.fn();
    renderRow({ onWatchedChange: jest.fn(), onOpen: jest.fn(), onOpenIntent });
    const open = screen.getByRole('button', { name: OPEN });

    fireEvent.pointerEnter(open);
    fireEvent.focus(open);
    expect(onOpenIntent).toHaveBeenCalledTimes(2);
    expect(onOpenIntent).toHaveBeenCalledWith(EPISODE);
  });

  it('opens an episode that has not aired from the whole row, with nothing to mark', () => {
    const onOpen = jest.fn();
    renderRow({ isAired: false, onOpen, onWatchedChange: jest.fn() });

    expect(screen.queryByRole('button', { name: MARK })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: OPEN }));
    expect(onOpen).toHaveBeenCalledWith(EPISODE);
  });

  it('picks from the whole row instead of opening while choosing where the viewer stopped', () => {
    const onPick = jest.fn();
    renderRow({ onOpen: jest.fn(), onWatchedChange: jest.fn(), onPick });

    expect(screen.queryByRole('button', { name: OPEN })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: MARK })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: PICK }));
    expect(onPick).toHaveBeenCalledWith(EPISODE);
  });

  it('offers no toggle for an episode that has not aired', () => {
    renderRow({ isAired: false, onWatchedChange: jest.fn() });

    expect(screen.queryByRole('button')).not.toBeInTheDocument();
  });

  it('says the date is not known yet for an episode without an air date', () => {
    renderRow({ episode: { ...EPISODE, airDate: undefined }, isAired: false });

    expect(screen.getByText(/Дата ще невідома/)).toBeInTheDocument();
  });
});

describe('EpisodeRow while the list is scrolling', () => {
  function touch(element: Element) {
    const point = { clientX: 0, clientY: 0, identifier: 1, target: element };
    fireEvent.touchStart(element, { targetTouches: [point], changedTouches: [point] });
    fireEvent.touchEnd(element, { targetTouches: [], changedTouches: [point] });
  }

  function renderZones() {
    const handlers = { onOpen: jest.fn(), onWatchedChange: jest.fn(), onPick: jest.fn() };
    renderRow({ onOpen: handlers.onOpen, onWatchedChange: handlers.onWatchedChange });
    renderRow({ onPick: handlers.onPick });
    return handlers;
  }

  const ZONES = [
    ['check', MARK, 'onWatchedChange'],
    ['row', OPEN, 'onOpen'],
    ['pick', PICK, 'onPick'],
  ] as const;

  it.each(ZONES)('ignores a tap on the %s that only stops the scroll', (_zone, name, handler) => {
    const handlers = renderZones();

    fireEvent.scroll(document);
    touch(screen.getByRole('button', { name }));

    expect(handlers[handler]).not.toHaveBeenCalled();
  });

  it.each(ZONES)('takes a tap on the %s once the list has settled', (_zone, name, handler) => {
    const handlers = renderZones();

    fireEvent.scroll(document);
    jest.spyOn(performance, 'now').mockReturnValue(performance.now() + 250);
    touch(screen.getByRole('button', { name }));
    jest.restoreAllMocks();

    expect(handlers[handler]).toHaveBeenCalledTimes(1);
  });
});

describe('EpisodeRow check animation', () => {
  function rowWith(props: Partial<Parameters<typeof EpisodeRow>[0]>) {
    return (
      <I18nProvider locale="uk" dictionary={getDictionary('uk')}>
        <ul>
          <EpisodeRow episode={EPISODE} isAired onOpen={jest.fn()} {...props} />
        </ul>
      </I18nProvider>
    );
  }

  function animationsIn(element: Element): string[] {
    return [...element.querySelectorAll('[class*="animate-check"]')].map(
      (node) => node.getAttribute('class')!.match(/animate-check-[a-z-]+/)![0],
    );
  }

  function endAnimation(element: Element, animationName: string) {
    const event = new Event('animationend', { bubbles: true });
    Object.defineProperty(event, 'animationName', { value: animationName });
    fireEvent(element, event);
  }

  it('stays still when the episode is marked from elsewhere, like a whole season at once', () => {
    const onWatchedChange = jest.fn();
    const { rerender } = render(rowWith({ onWatchedChange }));

    rerender(rowWith({ isWatched: true, onWatchedChange }));

    expect(animationsIn(screen.getByRole('button', { name: MARK }))).toEqual([]);
  });

  it('draws the check on the row the viewer tapped and settles once it is done', () => {
    const onWatchedChange = jest.fn();
    const { rerender } = render(rowWith({ onWatchedChange }));

    fireEvent.click(screen.getByRole('button', { name: MARK }));
    rerender(rowWith({ isWatched: true, onWatchedChange }));
    const check = screen.getByRole('button', { name: MARK });
    expect(animationsIn(check)).toContain('animate-check-ring-draw');

    endAnimation(check.querySelector('path')!, 'check-tick');
    expect(animationsIn(check)).toEqual([]);
  });

  it('undraws the ring when the viewer unmarks the episode', () => {
    const onWatchedChange = jest.fn();
    const { rerender } = render(rowWith({ isWatched: true, onWatchedChange }));

    fireEvent.click(screen.getByRole('button', { name: MARK }));
    rerender(rowWith({ isWatched: false, onWatchedChange }));

    expect(animationsIn(screen.getByRole('button', { name: MARK }))).toEqual([
      'animate-check-ring-undraw',
    ]);
  });

  it('does not replay the tap later when the save was rolled back', () => {
    const onWatchedChange = jest.fn();
    const { rerender } = render(rowWith({ onWatchedChange }));

    fireEvent.click(screen.getByRole('button', { name: MARK }));
    rerender(rowWith({ isWatched: true, onWatchedChange }));
    rerender(rowWith({ isWatched: false, onWatchedChange }));
    rerender(rowWith({ isWatched: true, onWatchedChange }));

    expect(animationsIn(screen.getByRole('button', { name: MARK }))).toEqual([]);
  });

  it('shows the source name under the episode name, kept from translation', () => {
    renderRow({
      episode: {
        ...EPISODE,
        title: 'Недосконалість липких каченят',
        originalTitle: 'The Adhesive Duck Deficiency',
      },
    });

    const original = screen.getByText('The Adhesive Duck Deficiency');
    expect(original).toHaveAttribute('lang', 'en');
    expect(original).toHaveAttribute('translate', 'no');
  });

  it('adds no source line when the episode has none', () => {
    const { container } = renderRow({});

    expect(container.querySelector('[lang]')).toBeNull();
  });

  it('marks the source name with its language', () => {
    renderRow({
      episode: {
        ...EPISODE,
        title: 'Розплата',
        originalTitle: 'Reckoning',
        originalTitleLanguage: 'fr',
      },
    });

    expect(screen.getByText('Reckoning')).toHaveAttribute('lang', 'fr');
  });

  it('shows a Latin source name to an English reader, marked with its language', () => {
    renderRow(
      {
        episode: {
          ...EPISODE,
          title: 'Недосконалість липких каченят',
          originalTitle: 'The Adhesive Duck Deficiency',
          originalTitleLanguage: 'en',
        },
      },
      'en',
    );

    expect(screen.getByText('The Adhesive Duck Deficiency')).toHaveAttribute('lang', 'en');
  });

  it('hides a source name an English reader cannot read', () => {
    const { container } = renderRow(
      {
        episode: {
          ...EPISODE,
          title: 'Flawless',
          originalTitle: 'Безупречная',
          originalTitleLanguage: 'ru',
        },
      },
      'en',
    );

    expect(screen.queryByText('Безупречная')).toBeNull();
    expect(container.querySelector('[lang]')).toBeNull();
  });

  it('sizes the row as the still plus its vertical padding, which the list relies on', () => {
    renderRow({ onOpen: jest.fn() });

    const row = screen.getByRole('button', { name: OPEN });
    expect(row).toHaveClass(ROW_PADDING_Y.className);
    expect(ROW_PADDING_Y.className).toBe(`py-${ROW_PADDING_Y.px / TAILWIND_SPACING_PX}`);
    expect(EPISODE_ROW_HEIGHT_PX).toBe(ROW_STILL_HEIGHT_PX + 2 * ROW_PADDING_Y.px);
  });

  it('guards by their fixed line-height classes that name, source name and meta fit the still', () => {
    const PX: Record<string, number> = { 'leading-5': 20, 'leading-4': 16, 'h-5': 20, 'gap-1': 4 };
    const heightOf = (element: Element, tokens: string[]) => {
      const token = tokens.find((candidate) => element.classList.contains(candidate));
      if (!token) throw new Error(`no fixed height on ${element.className}`);
      return PX[token];
    };
    renderRow({
      episode: {
        ...EPISODE,
        title: 'Недосконалість липких каченят',
        originalTitle: 'The Adhesive Duck Deficiency',
      },
    });

    const original = screen.getByText('The Adhesive Duck Deficiency');
    const titleBlock = original.parentElement!;
    const column = titleBlock.parentElement!;
    const name = screen.getByText('Недосконалість липких каченят');
    const meta = column.lastElementChild!;

    expect(column.children).toHaveLength(2);
    const total =
      heightOf(name, ['leading-5']) +
      heightOf(original, ['leading-4']) +
      heightOf(column, ['gap-1']) +
      heightOf(meta, ['h-5']);
    expect(total).toBeLessThanOrEqual(ROW_STILL_HEIGHT_PX);
  });
});
