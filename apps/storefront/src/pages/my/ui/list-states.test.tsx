import { render } from '@testing-library/react';
import { MAIN_LIBRARY_LISTS } from '@/entities/library';
import { I18nProvider, getDictionary } from '@/shared/i18n';
import { ChipsSkeleton, MatchCount } from './list-states';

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

  it('stays silent while the results are being updated', () => {
    expect(renderCount(4, true).getByRole('status')).toBeEmptyDOMElement();
  });
});
