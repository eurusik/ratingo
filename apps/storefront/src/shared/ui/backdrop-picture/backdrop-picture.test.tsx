import { render } from '@testing-library/react';
import { BackdropPicture } from './backdrop-picture';

const LARGE = 'https://img.test/w1280/andor.jpg';
const TAPPED = 'https://img.test/w780/andor.jpg';

function renderedImage(props: Partial<Parameters<typeof BackdropPicture>[0]> = {}) {
  const { container } = render(<BackdropPicture url={LARGE} {...props} />);
  return container.querySelector('img') as HTMLImageElement;
}

describe('BackdropPicture', () => {
  it('asks every screen for the one file that the page preloads', () => {
    const image = renderedImage();

    expect(image).toHaveAttribute('src', LARGE);
    expect(image).not.toHaveAttribute('srcset');
    expect(image.parentElement?.querySelector('source')).toBeNull();
    expect(image.style.backgroundImage).toBe('');
  });

  it('shows the already loaded picture behind the one that is still loading', () => {
    expect(renderedImage({ placeholderUrl: TAPPED }).style.backgroundImage).toContain(TAPPED);
  });
});
