import { useState } from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { getDictionary, I18nProvider } from '@/shared/i18n';
import { LanguageFlag } from '@/shared/ui';
import { languageChoices } from '@/pages/media-details/model/fix-language/language-choices';
import { LanguagePopoverField } from './language-field';

const dict = getDictionary('uk');
const choices = languageChoices(
  { originalLanguage: 'ja', blockedLanguages: ['ru'] },
  'trailer',
  dict,
  'uk',
);

function Form() {
  const [language, setLanguage] = useState<string | null>(null);
  return (
    <I18nProvider locale="uk" dictionary={dict}>
      <LanguagePopoverField
        choices={choices}
        use="trailer"
        label="Мова"
        value={language}
        error={null}
        isReadOnly={false}
        onPick={setLanguage}
      />
    </I18nProvider>
  );
}

describe('LanguagePopoverField', () => {
  const open = async () => {
    fireEvent.click(screen.getByRole('button', { name: /Мова/ }));
    return screen.findByRole('searchbox', { name: 'Знайти мову' });
  };
  const isClosed = () =>
    waitFor(() => expect(screen.queryByRole('searchbox')).not.toBeInTheDocument());

  it('closes after a language is picked', async () => {
    render(<Form />);
    await open();
    fireEvent.click(screen.getByRole('option', { name: 'Німецька' }));

    await isClosed();
    expect(screen.getByRole('group')).toHaveTextContent('Німецька');
  });

  it('closes after another language is picked in an empty search', async () => {
    render(<Form />);
    fireEvent.change(await open(), { target: { value: 'клінгонська' } });
    fireEvent.click(await screen.findByRole('button', { name: 'Інша мова' }));

    await isClosed();
    expect(screen.getByRole('group')).toHaveTextContent('Інша мова');
  });
});

describe('the flags of languages', () => {
  it.each([...choices.frequent, ...choices.all])('$name has a drawn one', ({ language }) => {
    const { container } = render(<LanguageFlag language={language} />);
    expect(container.querySelector('svg')).toBeInTheDocument();
  });

  it('shows letters for a language that nobody has drawn', () => {
    const { container } = render(<LanguageFlag language="dv" />);
    expect(container).toHaveTextContent('dv');
  });
});
