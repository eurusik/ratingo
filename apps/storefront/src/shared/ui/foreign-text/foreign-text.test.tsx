import { render, screen } from '@testing-library/react';
import { ForeignText } from './foreign-text';

describe('ForeignText', () => {
  it('marks the text with its language and keeps it from translation', () => {
    render(<ForeignText lang="fr">Le Fabuleux Destin</ForeignText>);

    const text = screen.getByText('Le Fabuleux Destin');
    expect(text.tagName).toBe('SPAN');
    expect(text).toHaveAttribute('lang', 'fr');
    expect(text).toHaveAttribute('translate', 'no');
  });

  it('renders as a paragraph with the given class', () => {
    render(
      <ForeignText as="p" lang="en" className="text-muted">
        Squid Game
      </ForeignText>,
    );

    const text = screen.getByText('Squid Game');
    expect(text.tagName).toBe('P');
    expect(text).toHaveClass('text-muted');
  });
});
