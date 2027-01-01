import { render } from '@testing-library/react';
import { nameArtOfLink } from '@/shared/lib';
import { PublishedBackdrop } from './published-pictures';

jest.mock('next/navigation', () => ({
  ...jest.requireActual('next/navigation'),
  usePathname: () => '/shows/andor',
}));

const BACKDROP = 'https://image.tmdb.org/t/p/w1280/andor.jpg';

function tapCardWith(imageUrl: string) {
  document.body.innerHTML = `<a href="/shows/andor"><span data-shared-art><img alt="" /></span></a>`;
  Object.defineProperty(document.querySelector('img'), 'currentSrc', { value: imageUrl });
  nameArtOfLink(document.querySelector('a') as HTMLAnchorElement);
  document.body.innerHTML = '';
}

function placeholders(): string[] {
  const { container } = render(<PublishedBackdrop mediaItemId="andor-id" url={BACKDROP} />);
  return [...container.querySelectorAll('img')].map((image) => {
    expect(image).toHaveAttribute('src', BACKDROP);
    return image.style.backgroundImage;
  });
}

describe('PublishedBackdrop', () => {
  it('keeps the backdrop of the tapped card on screen until the large one loads', () => {
    const small = 'https://image.tmdb.org/t/p/w780/andor.jpg';
    tapCardWith(small);

    expect(placeholders()).toEqual([
      expect.stringContaining(small),
      expect.stringContaining(small),
    ]);
  });

  it('gives phones their own backdrop and does not put the tapped one behind it', () => {
    tapCardWith('https://image.tmdb.org/t/p/w780/andor.jpg');
    const mobileUrl = 'https://image.tmdb.org/t/p/w1280/andor-phone.jpg';
    const { container } = render(
      <PublishedBackdrop mediaItemId="andor-id" url={BACKDROP} mobileUrl={mobileUrl} />,
    );

    const images = [...container.querySelectorAll('img')];
    expect(images.map((image) => image.getAttribute('src'))).toEqual([mobileUrl, mobileUrl]);
    expect(images.map((image) => image.style.backgroundImage)).toEqual(['', '']);
  });

  it.each([
    ['a poster', 'https://image.tmdb.org/t/p/w342/andor-poster.jpg'],
    ['a picture that is not from TMDB', 'https://img.test/andor.jpg'],
  ])('does not show %s of the tapped card as the backdrop', (_, imageUrl) => {
    tapCardWith(imageUrl);

    expect(placeholders()).toEqual(['', '']);
  });
});
