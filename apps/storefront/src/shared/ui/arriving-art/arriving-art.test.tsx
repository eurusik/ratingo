import { act, render } from '@testing-library/react';
import { nameArtOfLink } from '@/shared/lib';
import { ArrivingArt } from './arriving-art';

jest.mock('next/navigation', () => ({ usePathname: () => '/people/1-judy' }));

function clickAvatarLink() {
  document.body.innerHTML = `<a href="/people/1-judy"><span data-shared-art="person"><img alt="" /></span></a>`;
  const image = document.querySelector('img');
  Object.defineProperty(image, 'currentSrc', { value: 'https://img.test/judy-w154.jpg' });
  nameArtOfLink(document.querySelector('a') as HTMLAnchorElement);
  document.body.innerHTML = '';
}

describe('ArrivingArt', () => {
  it('shows the clicked frame and fades it once the navigation transition ends', () => {
    jest.useFakeTimers();
    clickAvatarLink();
    document.documentElement.setAttribute('data-nav-transition', 'nav-forward');

    const { container } = render(<ArrivingArt fadesAfterArrival />);
    const image = container.querySelector('img');
    expect(image).toHaveAttribute('src', 'https://img.test/judy-w154.jpg');

    act(() => jest.advanceTimersByTime(50));
    expect(image?.parentElement).not.toHaveClass('opacity-0');

    document.documentElement.removeAttribute('data-nav-transition');
    act(() => jest.advanceTimersByTime(50));
    expect(image?.parentElement).toHaveClass('opacity-0');
    jest.useRealTimers();
  });

  it('hands the same picture from the skeleton to the page, so it is never loaded or decoded twice', () => {
    clickAvatarLink();
    const { container, rerender } = render(<ArrivingArt key="skeleton" />);
    const pictureOfSkeleton = container.querySelector('img');
    expect(pictureOfSkeleton).toHaveProperty('decoding', 'sync');

    rerender(<ArrivingArt key="page" />);
    expect(container.querySelectorAll('img')).toHaveLength(1);
    expect(container.querySelector('img')).toBe(pictureOfSkeleton);
  });

  it('shows the fallback when the page was opened by a link without art', () => {
    document.body.innerHTML = `<a href="/people/1-judy">Judy</a>`;
    nameArtOfLink(document.querySelector('a') as HTMLAnchorElement);
    document.body.innerHTML = '';

    const { getByText } = render(<ArrivingArt fallback={<span>skeleton</span>} />);

    expect(getByText('skeleton')).toBeInTheDocument();
  });
});
