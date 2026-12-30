import { render, screen } from '@testing-library/react';
import { usePublishedText } from '@/features/fix-text';
import type { FixField } from '@/shared/api';
import { I18nProvider, getDictionary, type Locale } from '@/shared/i18n';
import type { TitleNames } from '@/shared/lib';
import { SecondaryTitleLine } from './secondary-title-line';

jest.mock('@/features/fix-text', () => ({ usePublishedText: jest.fn() }));

const AMELIE = {
  title: 'Амелі',
  originalTitle: 'Le Fabuleux Destin d’Amélie Poulain',
  originalLanguage: 'fr',
};
const ANIME = {
  title: 'Магічна битва',
  originalTitle: '呪術廻戦',
  originalLanguage: 'ja',
  englishTitle: 'JUJUTSU KAISEN',
};

const justPublished = (texts: Partial<Record<FixField, string | null>>) =>
  jest
    .mocked(usePublishedText)
    .mockImplementation((_place, field, pageText) =>
      field in texts ? (texts[field] ?? undefined) : (pageText ?? undefined),
    );

const renderLine = (names: TitleNames, locale: Locale = 'uk') =>
  render(
    <I18nProvider locale={locale} dictionary={getDictionary(locale)}>
      <SecondaryTitleLine mediaItemId="title" {...names} />
    </I18nProvider>,
  );

describe('SecondaryTitleLine', () => {
  beforeEach(() => justPublished({}));

  it('shows the line in its language and keeps browser translation off it', () => {
    renderLine(AMELIE);

    const line = screen.getByText(AMELIE.originalTitle);
    expect(line).toHaveAttribute('lang', 'fr');
    expect(line).toHaveAttribute('translate', 'no');
    expect(line.tagName).toBe('P');
  });

  it.each([
    ['uk', ANIME.title, ANIME.englishTitle],
    ['en', 'Sorcery Fight', ANIME.englishTitle],
  ] as const)('shows a %s reader English for an unreadable original', (locale, title, shown) => {
    renderLine({ ...ANIME, title }, locale);

    expect(screen.getByText(shown)).toHaveAttribute('lang', 'en');
  });

  it('renders nothing when the title says the same or there is nothing else', () => {
    expect(renderLine({ ...AMELIE, title: AMELIE.originalTitle }).container).toBeEmptyDOMElement();
    expect(renderLine({ title: 'Амелі', originalTitle: null }).container).toBeEmptyDOMElement();
  });

  it('shows the original title that has just been published', () => {
    justPublished({ 'media.originalTitle': 'Amélie' });
    renderLine(AMELIE);

    expect(screen.getByText('Amélie')).toHaveAttribute('lang', 'fr');
  });

  it('shows the English title that has just been published', () => {
    justPublished({ 'media.englishTitle': 'Jujutsu Kaisen: The Series' });
    renderLine(ANIME);

    expect(screen.getByText('Jujutsu Kaisen: The Series')).toBeInTheDocument();
  });

  it('leaves the page once the published title says the same', () => {
    justPublished({ 'media.title': AMELIE.originalTitle });

    expect(renderLine(AMELIE).container).toBeEmptyDOMElement();
  });
});
