import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { ExternalLink, Pause, Trash2 } from 'lucide-react';
import { I18nProvider, getDictionary } from '@/shared/i18n';
import { MediaRow, RowStatus } from './media-row';
import type { RowMenu } from './row-menu-item';

const uk = getDictionary('uk');

function renderRow(menu?: RowMenu) {
  return render(
    <I18nProvider locale="uk" dictionary={uk}>
      <MediaRow
        href="/shows/the-bear"
        title="Ведмідь"
        identity="С3 · Е2"
        status={<RowStatus>Ще 8 серій</RowStatus>}
        menu={menu}
      />
    </I18nProvider>,
  );
}

describe('MediaRow', () => {
  it('links the poster and text to the title page', () => {
    renderRow();

    const link = screen.getByRole('link');
    expect(link).toHaveAttribute('href', '/shows/the-bear');
    expect(link).toHaveTextContent('Ведмідь');
    expect(link).toHaveTextContent('С3 · Е2');
    expect(link).toHaveTextContent('Ще 8 серій');
  });

  it('opens the row sheet without a gesture and runs the destructive action', async () => {
    const pause = jest.fn();
    const remove = jest.fn();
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
    expect(dialog).toHaveTextContent('С3 · Е2');
    expect(within(dialog).getByRole('link', { name: 'Відкрити сторінку' })).toHaveAttribute(
      'href',
      '/shows/the-bear',
    );
    fireEvent.click(within(dialog).getByRole('button', { name: 'Прибрати з бібліотеки' }));

    expect(remove).toHaveBeenCalledTimes(1);
    expect(pause).not.toHaveBeenCalled();
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  });
});
