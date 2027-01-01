import { fireEvent, render } from '@testing-library/react';
import { DESKTOP_MEDIA_QUERY } from '@/shared/config';
import { BackdropPicture } from './backdrop-picture';

const LARGE = 'https://image.tmdb.org/t/p/w1280/andor.jpg';
const WIDE = 'https://image.tmdb.org/t/p/w1920/andor.jpg';
const OTHER = 'https://image.tmdb.org/t/p/w1280/dune.jpg';
const TAPPED = 'https://image.tmdb.org/t/p/w780/andor.jpg';

function renderBackdrop(props: Partial<Parameters<typeof BackdropPicture>[0]> = {}) {
  const { container, rerender } = render(<BackdropPicture url={LARGE} {...props} />);
  return {
    image: container.querySelector('img') as HTMLImageElement,
    wideSource: () => container.querySelector('source'),
    show: (url: string) => rerender(<BackdropPicture url={url} />),
  };
}

function finishLoadingWith(naturalWidth: number) {
  jest.spyOn(HTMLImageElement.prototype, 'complete', 'get').mockReturnValue(true);
  jest.spyOn(HTMLImageElement.prototype, 'naturalWidth', 'get').mockReturnValue(naturalWidth);
}

describe('BackdropPicture', () => {
  afterEach(() => jest.restoreAllMocks());

  it('gives the wide file to desktops and the large one to phones', () => {
    finishLoadingWith(1280);
    const { image, wideSource } = renderBackdrop();

    expect(image).toHaveAttribute('src', LARGE);
    expect(wideSource()).toHaveAttribute('srcset', WIDE);
    expect(wideSource()).toHaveAttribute('media', DESKTOP_MEDIA_QUERY);
  });

  it('falls back to the large file when the wide one fails', () => {
    finishLoadingWith(1280);
    const { image, wideSource, show } = renderBackdrop();

    fireEvent.error(image);
    expect(wideSource()).toBeNull();
    expect(image).toHaveAttribute('src', LARGE);

    show(OTHER);
    expect(wideSource()).toHaveAttribute('srcset', OTHER.replace('w1280', 'w1920'));
  });

  it('gives phones their own picture and desktops the shared one', () => {
    finishLoadingWith(1280);
    const { image, wideSource } = renderBackdrop({ mobileUrl: OTHER });

    expect(image).toHaveAttribute('src', OTHER);
    expect(wideSource()).toHaveAttribute('srcset', WIDE);
  });

  it('never shows the phone picture on a desktop after the wide file fails', () => {
    finishLoadingWith(1280);
    const { image, wideSource } = renderBackdrop({ mobileUrl: OTHER });

    fireEvent.error(image);

    expect(wideSource()).toBeNull();
    expect(image).toHaveAttribute('src', LARGE);
  });

  it('falls back also when the wide file failed before the page came alive', () => {
    finishLoadingWith(0);

    expect(renderBackdrop().wideSource()).toBeNull();
  });

  it('shows the already loaded picture behind the one that is still loading', () => {
    expect(renderBackdrop().image.style.backgroundImage).toBe('');
    expect(renderBackdrop({ placeholderUrl: TAPPED }).image.style.backgroundImage).toContain(
      TAPPED,
    );
  });
});
