import { render, screen } from '@testing-library/react';
import { I18nProvider, getDictionary } from '@/shared/i18n';
import { AboutSection } from './about-section';

const MOVIE = { mediaItemId: 'dune', type: 'movie' } as const;

function open(texts: { tagline?: string; overview?: string }) {
  return render(
    <I18nProvider locale="uk" dictionary={getDictionary('uk')}>
      <AboutSection media={MOVIE} {...texts} />
    </I18nProvider>,
  );
}

describe('AboutSection', () => {
  it('puts the tagline above the overview', () => {
    open({ tagline: 'Хай живуть бійці', overview: 'Пол Атрід живе серед фременів.' });

    const tagline = screen.getByText('Хай живуть бійці');
    const overview = screen.getByText('Пол Атрід живе серед фременів.');
    expect(tagline.compareDocumentPosition(overview)).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
  });

  it('shows the tagline of a title without an overview', () => {
    open({ tagline: 'Хай живуть бійці' });
    expect(screen.getByRole('heading', { name: 'Про фільм' })).toBeInTheDocument();
    expect(screen.getByText('Хай живуть бійці')).toBeInTheDocument();
  });

  it('has no section when there is nothing to tell', () => {
    expect(open({}).container).toBeEmptyDOMElement();
  });
});
