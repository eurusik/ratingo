import type { ComponentProps } from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { Button } from '@heroui/react';
import { I18nProvider, getDictionary } from '@/shared/i18n';
import { Sheet } from './sheet';

const uk = getDictionary('uk');

function renderSheet(footer?: string) {
  return render(
    <I18nProvider locale="uk" dictionary={uk}>
      <Sheet trigger={<Button>Фільтри</Button>} title="Фільтри" footer={footer}>
        <p>Жанри</p>
      </Sheet>
    </I18nProvider>,
  );
}

describe('Sheet', () => {
  it('opens a labelled dialog from the trigger', async () => {
    renderSheet();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Фільтри' }));

    const dialog = await screen.findByRole('dialog', { name: 'Фільтри' });
    expect(dialog).toHaveTextContent('Жанри');
  });

  it('closes with the localized close button', async () => {
    renderSheet('Застосувати');
    fireEvent.click(screen.getByRole('button', { name: 'Фільтри' }));
    const dialog = await screen.findByRole('dialog');
    expect(dialog).toHaveTextContent('Застосувати');

    fireEvent.click(screen.getByRole('button', { name: uk.common.close }));

    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  });

  it('keeps the title as the dialog name next to a leading visual and a description', async () => {
    render(
      <I18nProvider locale="uk" dictionary={uk}>
        <Sheet
          trigger={<Button>Ще</Button>}
          title="Чорне дзеркало"
          description="Серіал · 2011"
          leading={<span data-testid="poster" />}
        >
          <p>Відкрити сторінку</p>
        </Sheet>
      </I18nProvider>,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Ще' }));

    const dialog = await screen.findByRole('dialog', { name: 'Чорне дзеркало' });
    expect(dialog).toHaveTextContent('Серіал · 2011');
    expect(screen.getByTestId('poster')).toBeInTheDocument();
  });

  describe('when it moves', () => {
    const OPEN_AT = 600;
    const scroller = () => document.querySelector<HTMLElement>('[data-sheet-scroll]')!;

    const placeSheet = () => {
      jest.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (
        this: Element,
      ) {
        const rest = this.matches('.sheet__dialog') ? window.innerHeight : 0;
        const top = this === scroller() ? 0 : rest + OPEN_AT - scroller().scrollTop;
        return { top, bottom: top, left: 0, right: 0, width: 0, height: 0 } as DOMRect;
      });
    };

    const renderControlled = (events: Partial<ComponentProps<typeof Sheet>>) =>
      render(
        <I18nProvider locale="uk" dictionary={uk}>
          <Sheet isOpen {...events} title="Чернетка">
            <p>Текст</p>
          </Sheet>
        </I18nProvider>,
      );

    afterEach(() => jest.restoreAllMocks());

    it('comes back into view when the screen keeps it open', async () => {
      const onOpenChange = jest.fn();
      renderControlled({ onOpenChange });
      await screen.findByRole('dialog', { name: 'Чернетка' });
      placeSheet();
      scroller().scrollTop = 0;

      fireEvent.click(screen.getByRole('button', { name: uk.common.close }));

      expect(onOpenChange).toHaveBeenCalledWith(false);
      await waitFor(() => expect(scroller().scrollTop).toBe(OPEN_AT), { timeout: 3000 });
      expect(scroller()).not.toHaveAttribute('data-handle-dragging');
    });

    it.each([
      { swipe: 'sideways from the screen edge', from: 5, to: { x: 40, y: 2 }, isLeft: true },
      { swipe: 'sideways from the middle', from: 200, to: { x: 240, y: 2 }, isLeft: false },
      { swipe: 'down from the screen edge', from: 5, to: { x: 6, y: 40 }, isLeft: false },
    ])(
      'leaves to the system only a swipe that may go back: $swipe',
      async ({ from, to, isLeft }) => {
        renderControlled({});
        const text = await screen.findByText('Текст');
        placeSheet();
        scroller().scrollTop = OPEN_AT;
        const startY = 300;

        fireEvent.touchStart(text, { touches: [{ clientX: from, clientY: startY }] });
        const isUntouched = fireEvent.touchMove(text, {
          touches: [{ clientX: to.x, clientY: startY + to.y }],
        });

        expect(isUntouched).toBe(isLeft);
        fireEvent.touchEnd(text, { touches: [] });
      },
    );

    it('reports that it is open only when it reaches its place', async () => {
      const onSheetSettledOpen = jest.fn();
      renderControlled({ onSheetSettledOpen });
      await screen.findByRole('dialog', { name: 'Чернетка' });
      placeSheet();

      scroller().scrollTop = OPEN_AT / 2;
      fireEvent.scroll(scroller());
      expect(onSheetSettledOpen).not.toHaveBeenCalled();

      scroller().scrollTop = OPEN_AT;
      fireEvent.scroll(scroller());
      expect(onSheetSettledOpen).toHaveBeenCalled();
    });
  });
});
