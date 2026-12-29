import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { ExternalLink, Pause, Trash2 } from 'lucide-react';
import { I18nProvider, getDictionary } from '@/shared/i18n';
import { MediaRow, RowEvent, RowStatus } from './media-row';
import { RowCheckButton } from './row-buttons';
import type { RowMenu } from './row-menu-item';

jest.mock('next/navigation', () => ({ useRouter: () => ({ push: jest.fn() }) }));

const uk = getDictionary('uk');

function renderRow(menu?: RowMenu) {
  return render(
    <I18nProvider locale="uk" dictionary={uk}>
      <MediaRow
        href="/shows/the-bear"
        title="Ведмідь"
        identity="С3 Е2"
        status={<RowStatus>Ще 8 серій</RowStatus>}
        menu={menu}
      />
    </I18nProvider>,
  );
}

describe('MediaRow', () => {
  it('draws the given art in place of the poster', () => {
    render(
      <I18nProvider locale="uk" dictionary={uk}>
        <MediaRow
          href="/people/137427-denis-villeneuve"
          title="Дені Вільнев"
          identity="7 з 25 переглянуто"
          art={<span data-testid="avatar" />}
        />
      </I18nProvider>,
    );

    expect(screen.getByRole('link')).toContainElement(screen.getByTestId('avatar'));
    expect(screen.getByRole('link').querySelector('.poster-outline')).toBeNull();
  });

  it('links the poster and text to the title page', () => {
    renderRow();

    const link = screen.getByRole('link');
    expect(link).toHaveAttribute('href', '/shows/the-bear');
    expect(link).toHaveTextContent('Ведмідь');
    expect(link).toHaveTextContent('С3 Е2');
    expect(link).toHaveTextContent('Ще 8 серій');
  });

  it('hands its poster to the title page it opens', () => {
    renderRow();

    expect(screen.getByRole('link').querySelector('.poster-outline')).toHaveAttribute(
      'data-shared-art',
    );
  });

  it('renders a plain row without a link when there is no page to open', () => {
    render(
      <I18nProvider locale="uk" dictionary={uk}>
        <MediaRow title="Ведмідь" identity="Серіал · 2022" />
      </I18nProvider>,
    );

    expect(screen.queryByRole('link')).not.toBeInTheDocument();
    expect(document.querySelector('[data-shared-art]')).toBeNull();
    expect(screen.getByText('Серіал · 2022')).toBeInTheDocument();
  });

  it('runs an action of the row sheet only after the sheet has closed', async () => {
    const pause = jest.fn();
    const remove = jest.fn(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    renderRow({
      label: 'Ще дії: Ведмідь',
      items: [
        { id: 'pause', label: 'Пауза', icon: Pause, onAction: pause },
        { id: 'open', label: 'Відкрити сторінку', icon: ExternalLink, href: '/shows/the-bear' },
      ],
      destructive: { id: 'remove', label: 'Прибрати з бібліотеки', icon: Trash2, onAction: remove },
    });

    const [sheetButton] = screen
      .getAllByRole('button', { name: 'Ще дії: Ведмідь' })
      .filter((button) => !button.hasAttribute('aria-haspopup'));
    fireEvent.click(sheetButton);

    const dialog = await screen.findByRole('dialog', { name: 'Ведмідь' });
    expect(dialog).toHaveTextContent('С3 Е2');
    expect(within(dialog).getByRole('link', { name: 'Відкрити сторінку' })).toHaveAttribute(
      'href',
      '/shows/the-bear',
    );
    fireEvent.click(within(dialog).getByRole('button', { name: 'Прибрати з бібліотеки' }));

    expect(remove).not.toHaveBeenCalled();
    await waitFor(() => expect(remove).toHaveBeenCalledTimes(1));
    expect(remove.mock.results[0].type).toBe('return');
    expect(pause).not.toHaveBeenCalled();
  });

  it('runs an action of the desktop menu only after the menu has closed', async () => {
    const pause = jest.fn(() => expect(screen.queryByRole('menu')).not.toBeInTheDocument());
    renderRow({
      label: 'Ще дії: Ведмідь',
      items: [{ id: 'pause', label: 'Пауза', icon: Pause, onAction: pause }],
    });

    const [menuButton] = screen
      .getAllByRole('button', { name: 'Ще дії: Ведмідь' })
      .filter((button) => button.hasAttribute('aria-haspopup'));
    fireEvent.click(menuButton);
    fireEvent.click(await screen.findByRole('menuitem', { name: 'Пауза' }));

    expect(pause).not.toHaveBeenCalled();
    await waitFor(() => expect(pause).toHaveBeenCalledTimes(1));
    expect(pause.mock.results[0].type).toBe('return');
  });

  it('leaves the desktop menu out when the menu is for phones only', () => {
    renderRow({
      label: 'Ще дії: Ведмідь',
      items: [{ id: 'read', label: 'Позначити прочитаним', icon: Pause, onAction: jest.fn() }],
      isPhoneOnly: true,
    });

    const menuButtons = screen.getAllByRole('button', { name: 'Ще дії: Ведмідь' });
    expect(menuButtons).toHaveLength(1);
    expect(menuButtons[0]).not.toHaveAttribute('aria-haspopup');
  });

  it('stays the same row without buttons when its menu becomes empty', () => {
    const rowWith = (items: RowMenu['items']) => (
      <I18nProvider locale="uk" dictionary={uk}>
        <MediaRow
          href="/shows/the-bear"
          title="Ведмідь"
          identity="С3 Е2"
          menu={{ label: 'Ще дії: Ведмідь', items, swipe: items }}
        />
      </I18nProvider>
    );
    const { rerender } = render(rowWith([{ id: 'read', label: 'Прочитано', icon: Pause }]));
    const link = screen.getByRole('link');

    rerender(rowWith([]));

    expect(screen.getByRole('link')).toBe(link);
    expect(screen.queryByRole('button', { hidden: true })).not.toBeInTheDocument();
  });

  it('puts an event chip on the status line inside the title link', () => {
    render(
      <I18nProvider locale="uk" dictionary={uk}>
        <MediaRow
          href="/shows/the-bear"
          title="Ведмідь"
          identity="С3 Е10"
          status={<RowEvent tone="warning">Фінал сезону</RowEvent>}
        />
      </I18nProvider>,
    );

    expect(screen.getByRole('link')).toHaveTextContent('Фінал сезону');
  });
});

describe('RowCheckButton', () => {
  it('reports its checked state to assistive tech', () => {
    const onCheck = jest.fn();
    render(<RowCheckButton label="Позначити переглянутою" isChecked onCheck={onCheck} />);

    const button = screen.getByRole('button', { name: 'Позначити переглянутою' });
    expect(button).toHaveAttribute('aria-pressed', 'true');
    fireEvent.click(button);
    expect(onCheck).toHaveBeenCalledTimes(1);
  });
});
