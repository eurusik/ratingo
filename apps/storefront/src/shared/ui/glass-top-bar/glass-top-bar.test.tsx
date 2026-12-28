import { fireEvent, render, screen } from '@testing-library/react';
import { GlassTopBar } from './glass-top-bar';
import { GLASS_BAR_PAGE_TITLE } from './glass-top-bar-layout';

jest.mock('next/navigation', () => ({ useRouter: () => ({ back: jest.fn(), push: jest.fn() }) }));

const BAR_BOTTOM = 60;
const TITLE_HEIGHT = 30;

const rect = (top: number, height: number) => ({ top, bottom: top + height }) as DOMRect;

function renderPage() {
  const { container } = render(
    <article>
      <GlassTopBar
        title="Дюна"
        backHref="/"
        backLabel="Назад"
        resting={<span>100 дивляться</span>}
        trailing={() => null}
      />
      <h1 {...GLASS_BAR_PAGE_TITLE}>Дюна</h1>
    </article>,
  );
  const bar = container.querySelector<HTMLElement>('[data-top-bar]')!;
  const pageTitle = screen.getByRole('heading', { level: 1 });
  bar.getBoundingClientRect = () => rect(0, BAR_BOTTOM);
  const scrollTitleTo = (top: number) => {
    pageTitle.getBoundingClientRect = () => rect(top, TITLE_HEIGHT);
    fireEvent.scroll(window);
  };
  return { bar, scrollTitleTo };
}

const barTitle = (bar: HTMLElement) => bar.querySelector('span.truncate');

describe('GlassTopBar', () => {
  it('stays clear while the page title is below it', () => {
    const { bar, scrollTitleTo } = renderPage();

    scrollTitleTo(BAR_BOTTOM);

    expect(bar).not.toHaveAttribute('data-glass-bar');
    expect(screen.getByText('100 дивляться')).toBeInTheDocument();
  });

  it('covers the page as soon as the page title slides under it', () => {
    const { bar, scrollTitleTo } = renderPage();

    scrollTitleTo(BAR_BOTTOM - 1);

    expect(bar).toHaveAttribute('data-glass-bar');
    expect(screen.getByText('100 дивляться')).toBeInTheDocument();
    expect(barTitle(bar)).toBeNull();
  });

  it('shows its own title once the page title is gone, and clears again on the way back', () => {
    const { bar, scrollTitleTo } = renderPage();

    scrollTitleTo(BAR_BOTTOM - TITLE_HEIGHT);
    expect(barTitle(bar)).toHaveTextContent('Дюна');
    expect(screen.queryByText('100 дивляться')).not.toBeInTheDocument();

    scrollTitleTo(BAR_BOTTOM + 100);
    expect(bar).not.toHaveAttribute('data-glass-bar');
    expect(barTitle(bar)).toBeNull();
  });
});
