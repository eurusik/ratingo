import type { ReactNode } from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { I18nProvider, getDictionary } from '@/shared/i18n';
import { ShowMore } from './show-more';

type ObserverCallback = (entries: Array<{ isIntersecting: boolean }>) => void;

const uk = getDictionary('uk');

let reach: ObserverCallback | undefined;

beforeEach(() => {
  reach = undefined;
  window.IntersectionObserver = jest.fn((callback: ObserverCallback) => {
    reach = callback;
    return { observe: jest.fn(), disconnect: jest.fn() };
  }) as unknown as typeof IntersectionObserver;
});

afterEach(() => {
  Object.defineProperty(document.documentElement, 'scrollHeight', {
    configurable: true,
    value: 0,
  });
});

function setPageHeight(screens: number) {
  Object.defineProperty(document.documentElement, 'scrollHeight', {
    configurable: true,
    value: window.innerHeight * screens,
  });
}

function withDictionary(node: ReactNode) {
  return (
    <I18nProvider locale="uk" dictionary={uk}>
      {node}
    </I18nProvider>
  );
}

function showMore({
  hasMore = true,
  rearmKey = 1,
  onMore = jest.fn(),
}: { hasMore?: boolean; rearmKey?: number; onMore?: () => void } = {}) {
  return withDictionary(
    <ShowMore
      hasMore={hasMore}
      label="Показати ще"
      loadingLabel="Завантаження"
      rearmKey={rearmKey}
      onMore={onMore}
    />,
  );
}

describe('ShowMore', () => {
  it('waits for the first press, then keeps loading as the end scrolls into view', () => {
    const onMore = jest.fn();
    const { rerender } = render(showMore({ onMore }));

    expect(reach).toBeUndefined();
    fireEvent.click(screen.getByRole('button', { name: 'Показати ще' }));
    expect(onMore).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole('button')).not.toBeInTheDocument();

    rerender(showMore({ onMore, rearmKey: 2 }));
    act(() => reach?.([{ isIntersecting: true }]));
    expect(onMore).toHaveBeenCalledTimes(2);
  });

  it('offers a way back up next to «Показати ще» on a long page', () => {
    setPageHeight(5);
    render(showMore());

    expect(screen.getByRole('button', { name: 'Показати ще' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Нагору' })).toBeInTheDocument();
  });

  it('keeps a short list free of the way back up', () => {
    setPageHeight(1);
    render(showMore());

    expect(screen.queryByRole('button', { name: 'Нагору' })).not.toBeInTheDocument();
  });

  it('closes a long list with its end and a way back up', () => {
    setPageHeight(5);
    render(showMore({ hasMore: false }));

    expect(screen.getByText('Це все. Далі тільки титри')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Нагору' })).toBeInTheDocument();
  });

  it('renders nothing at the end of a short list', () => {
    setPageHeight(1);
    const { container } = render(showMore({ hasMore: false }));

    expect(container).toBeEmptyDOMElement();
  });
});
