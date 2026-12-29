import { render } from '@testing-library/react';
import { MAIN_LIBRARY_LISTS } from '@/entities/library';
import { I18nProvider, getDictionary } from '@/shared/i18n';
import { ChipsSkeleton, EmptyList, MatchCount } from './list-states';

jest.mock('next/navigation', () => ({ useRouter: () => ({ push: jest.fn() }) }));

describe('ChipsSkeleton', () => {
  it('draws one pill per list chip', () => {
    const { container } = render(<ChipsSkeleton />);

    expect(container.querySelectorAll('.skeleton')).toHaveLength(MAIN_LIBRARY_LISTS.length);
  });
});

describe('MatchCount', () => {
  const uk = getDictionary('uk');
  const renderCount = (count: number, isUpdating = false) =>
    render(
      <I18nProvider locale="uk" dictionary={uk}>
        <MatchCount count={count} isUpdating={isUpdating} />
      </I18nProvider>,
    );

  it.each([
    [1, '1 збіг'],
    [3, '3 збіги'],
    [5, '5 збігів'],
  ])('counts %i matches in Ukrainian', (count, text) => {
    expect(renderCount(count).getByRole('status')).toHaveTextContent(text);
  });

  it('leaves zero to screen readers, the empty state already says it', () => {
    expect(renderCount(0).getByText('0 збігів')).toHaveClass('sr-only');
  });

  it('stays silent while the results are being updated', () => {
    expect(renderCount(4, true).getByRole('status')).toBeEmptyDOMElement();
  });
});

describe('EmptyList', () => {
  it.each([
    { list: 'plan', mascot: 'dream' },
    { list: 'history', mascot: 'box' },
  ] as const)(
    'sits the raccoon on the empty $list list above its way forward',
    ({ list, mascot }) => {
      const uk = getDictionary('uk');
      const copy = uk.my[list].empty;
      const { container, getByRole } = render(
        <I18nProvider locale="uk" dictionary={uk}>
          <EmptyList mascot={mascot} {...copy} href="/browse" />
        </I18nProvider>,
      );

      expect(container.querySelector('[aria-hidden] img')).toBeInTheDocument();
      expect(getByRole('heading', { level: 3 })).toHaveTextContent(copy.title);
      expect(getByRole('link', { name: copy.action })).toHaveAttribute('href', '/browse');
    },
  );
});
