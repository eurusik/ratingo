import { episodeOriginalTitle } from './episode-format';
import type { Episode } from './season';

const episode = (title: string | undefined, originalTitle?: string): Episode => ({
  seasonNumber: 3,
  number: 8,
  title,
  originalTitle,
});

describe('episodeOriginalTitle', () => {
  it('shows the source name under a translated name', () => {
    expect(
      episodeOriginalTitle(
        episode('Недосконалість липких каченят', 'The Adhesive Duck Deficiency'),
        'uk',
      ),
    ).toBe('The Adhesive Duck Deficiency');
  });

  it('hides the source name when the list already shows it', () => {
    expect(episodeOriginalTitle(episode('Cease & Desist', 'Cease & Desist'), 'uk')).toBeUndefined();
    expect(episodeOriginalTitle(episode('Pilot', 'Pilot'), 'en')).toBeUndefined();
  });

  it('shows the source name under the numbered fallback of an untitled episode', () => {
    expect(episodeOriginalTitle(episode(undefined, 'The Gorilla Experiment'), 'en')).toBe(
      'The Gorilla Experiment',
    );
  });

  it('hides a source name the reader cannot read', () => {
    expect(episodeOriginalTitle(episode('Серія 1', '第1話'), 'uk')).toBeUndefined();
  });
});
