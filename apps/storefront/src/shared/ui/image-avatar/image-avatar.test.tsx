import { act, fireEvent, render, screen } from '@testing-library/react';
import { ImageAvatar } from './image-avatar';

const PHOTO = 'https://image.tmdb.org/t/p/w154/photo.jpg';

function brokenImage(): void {
  Object.defineProperty(HTMLImageElement.prototype, 'complete', {
    configurable: true,
    get: () => true,
  });
  Object.defineProperty(HTMLImageElement.prototype, 'naturalWidth', {
    configurable: true,
    get: () => 0,
  });
}

function restoreImage(): void {
  Reflect.deleteProperty(HTMLImageElement.prototype, 'complete');
  Reflect.deleteProperty(HTMLImageElement.prototype, 'naturalWidth');
}

describe('ImageAvatar', () => {
  afterEach(restoreImage);

  it('renders the photo on the first render over the initial until it loads', () => {
    const { container } = render(<ImageAvatar name="Зендея" src={PHOTO} pixels={88} />);

    expect(container.querySelector('img')).toHaveAttribute('src', PHOTO);
    expect(container.querySelector('img')).toHaveAttribute('loading', 'lazy');
    expect(screen.getByText('З')).toBeInTheDocument();

    fireEvent.load(container.querySelector('img')!);

    expect(screen.queryByText('З')).toBeNull();
    expect(container.querySelector('img')).toHaveAttribute('src', PHOTO);
  });

  it('shows the initial when there is no photo', () => {
    render(<ImageAvatar name="зендея" src={null} pixels={48} />);

    expect(screen.getByText('З')).toBeInTheDocument();
    expect(document.querySelector('img')).toBeNull();
  });

  it('falls back to the initial when the photo fails to load', async () => {
    render(<ImageAvatar name="Тімоті Шаламе" src={PHOTO} pixels={48} />);

    await act(async () => {
      fireEvent.error(document.querySelector('img')!);
    });

    expect(screen.getByText('Т')).toBeInTheDocument();
    expect(document.querySelector('img')).toBeNull();
  });

  it('falls back when the photo already failed before hydration', () => {
    brokenImage();

    render(<ImageAvatar name="Остін Батлер" src={PHOTO} pixels={48} />);

    expect(screen.getByText('О')).toBeInTheDocument();
    expect(document.querySelector('img')).toBeNull();
  });

  it('tries a new photo after the previous one failed', async () => {
    const { rerender } = render(<ImageAvatar name="Леа Сейду" src={PHOTO} pixels={48} />);
    await act(async () => {
      fireEvent.error(document.querySelector('img')!);
    });

    rerender(<ImageAvatar name="Леа Сейду" src={`${PHOTO}?v=2`} pixels={48} />);

    expect(document.querySelector('img')).toHaveAttribute('src', `${PHOTO}?v=2`);
  });

  it('loads at once when asked to', () => {
    render(<ImageAvatar name="Ти" src={PHOTO} pixels={32} loading="eager" />);

    expect(document.querySelector('img')).toHaveAttribute('loading', 'eager');
  });
});
