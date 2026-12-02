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
});
