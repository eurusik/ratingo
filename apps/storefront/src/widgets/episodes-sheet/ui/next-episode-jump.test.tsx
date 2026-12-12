import { fireEvent, render, screen } from '@testing-library/react';
import type { Episode } from '@/entities/episode';
import { I18nProvider, getDictionary } from '@/shared/i18n';
import type { JumpDirection } from '../model/reveal-next';
import { NextEpisodeJump } from './next-episode-jump';

const E48: Episode = { id: 'e48', seasonNumber: 2, number: 48, title: 'Серія 48' };

function renderJump(direction: JumpDirection) {
  const onJump = jest.fn();
  render(
    <I18nProvider locale="uk" dictionary={getDictionary('uk')}>
      <NextEpisodeJump episode={E48} direction={direction} onJump={onJump} />
    </I18nProvider>,
  );
  return {
    onJump,
    button: screen.getByRole('button', { name: /наступна серія С2 Е48$/ }),
  };
}

describe('NextEpisodeJump', () => {
  it('names only the episode within the shown season', () => {
    const { button } = renderJump('down');

    expect(button).toHaveTextContent('До Е48');
    expect(button).toHaveAccessibleName('До Е48, наступна серія С2 Е48');
    expect(button.querySelector('.lucide-arrow-down')).not.toBeNull();
  });

  it('names the season when the next episode is in another one', () => {
    const { button } = renderJump('back');

    expect(button).toHaveTextContent('До С2 Е48');
    expect(button).toHaveAccessibleName('До С2 Е48, наступна серія С2 Е48');
    expect(button.querySelector('.lucide-arrow-left')).not.toBeNull();
  });

  it('jumps when pressed', () => {
    const { button, onJump } = renderJump('up');
    fireEvent.click(button);

    expect(onJump).toHaveBeenCalledTimes(1);
  });
});
