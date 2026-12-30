import { act, renderHook } from '@testing-library/react';
import { forgetPublishedValues, rememberPublishedValues } from './published-values';
import { usePublishedPicture } from './use-published-picture';

const MOVIE = { mediaItemId: 'movie' };
const PAGE = 'https://image.tmdb.org/t/p/w500/old.jpg';
const PLACEHOLDER = 'https://image.tmdb.org/t/p/w342/old.jpg';
const publishPoster = (value: string | null, replaced: string | null) =>
  act(() =>
    rememberPublishedValues(MOVIE, [{ field: 'media.posterPath', value, replaced: [replaced] }]),
  );
const pictureOn = (pageUrl: string | undefined) =>
  renderHook(() => usePublishedPicture('movie', 'media.posterPath', pageUrl)).result.current;

describe('usePublishedPicture', () => {
  afterEach(() => act(() => forgetPublishedValues()));

  it('leaves every size of the page alone until something is published', () => {
    const pictureUrl = pictureOn(PAGE);

    expect(pictureUrl(PAGE, 'w500')).toBe(PAGE);
    expect(pictureUrl(PLACEHOLDER, 'w342')).toBe(PLACEHOLDER);
  });

  it('shows the published picture in the size of each place', () => {
    publishPoster('/new.jpg', '/old.jpg');
    const pictureUrl = pictureOn(PAGE);

    expect(pictureUrl(PAGE, 'w500')).toBe('https://image.tmdb.org/t/p/w500/new.jpg');
    expect(pictureUrl(PLACEHOLDER, 'w342')).toBe('https://image.tmdb.org/t/p/w342/new.jpg');
  });

  it('fills a page without a picture and empties one whose picture is gone', () => {
    publishPoster('/new.jpg', null);
    expect(pictureOn(undefined)(undefined, 'w500')).toBe('https://image.tmdb.org/t/p/w500/new.jpg');

    publishPoster(null, '/new.jpg');
    expect(pictureOn(undefined)(undefined, 'w500')).toBeUndefined();
  });

  it('believes a page that already has another picture', () => {
    publishPoster('/new.jpg', '/old.jpg');
    const theirs = 'https://image.tmdb.org/t/p/w500/theirs.jpg';

    expect(pictureOn(theirs)(theirs, 'w500')).toBe(theirs);
  });
});
