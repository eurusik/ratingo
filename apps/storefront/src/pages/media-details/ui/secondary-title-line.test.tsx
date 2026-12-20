import { render, screen } from '@testing-library/react';
import { SecondaryTitleLine } from './secondary-title-line';

describe('SecondaryTitleLine', () => {
  it('shows the line in its language and keeps browser translation off it', () => {
    render(
      <SecondaryTitleLine line={{ text: 'Le Fabuleux Destin d’Amélie Poulain', lang: 'fr' }} />,
    );

    const line = screen.getByText('Le Fabuleux Destin d’Amélie Poulain');
    expect(line).toHaveAttribute('lang', 'fr');
    expect(line).toHaveAttribute('translate', 'no');
    expect(line.tagName).toBe('P');
  });

  it('renders nothing without a line', () => {
    const { container } = render(<SecondaryTitleLine />);

    expect(container).toBeEmptyDOMElement();
  });
});
