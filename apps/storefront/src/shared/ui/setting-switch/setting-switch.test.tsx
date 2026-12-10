import { render, screen } from '@testing-library/react';
import { SettingSwitch } from './setting-switch';

describe('SettingSwitch', () => {
  it('keeps the switch, label and hint inside the pressable area', () => {
    const { container } = render(
      <SettingSwitch label="Стежити" hint="Підказка" isSelected={false} onChange={jest.fn()} />,
    );
    const pressable = container.querySelector('[data-slot="switch-content"]');

    expect(pressable?.querySelector('[data-slot="switch-control"]')).not.toBeNull();
    expect(pressable).toContainElement(screen.getByText('Стежити'));
    expect(pressable).toContainElement(screen.getByText('Підказка'));
    expect(screen.getByRole('switch', { name: 'Стежити' })).toHaveAccessibleDescription('Підказка');
  });

  it('shows and announces why a switch is locked', () => {
    render(
      <SettingSwitch
        label="Режисура"
        hint="25 робіт"
        isSelected
        isDisabled
        disabledReason="Хоча б одна роль має лишитися"
        onChange={jest.fn()}
      />,
    );
    const roleSwitch = screen.getByRole('switch', { name: 'Режисура' });

    expect(roleSwitch).toHaveAccessibleDescription('25 робіт Хоча б одна роль має лишитися');
    const reason = screen.getByText('Хоча б одна роль має лишитися');
    expect(reason).toBeVisible();
    expect(reason.closest('[aria-hidden="true"]')).toBeNull();
    expect(reason.closest('label, [data-slot="switch"]')).toBeNull();
  });

  it('names the switch by its label alone and reads the hint as its description', () => {
    render(
      <SettingSwitch label="Режисура" hint="25 робіт · 2 скоро" isSelected onChange={jest.fn()} />,
    );

    expect(screen.getByRole('switch')).toHaveAccessibleName('Режисура');
    expect(screen.getByRole('switch')).toHaveAccessibleDescription('25 робіт · 2 скоро');
  });

  it('keeps the reason out while the switch can be used', () => {
    render(
      <SettingSwitch
        label="Режисура"
        hint="25 робіт"
        isSelected
        disabledReason="Хоча б одна роль має лишитися"
        onChange={jest.fn()}
      />,
    );

    expect(screen.getByRole('switch', { name: 'Режисура' })).toHaveAccessibleDescription(
      '25 робіт',
    );
    expect(screen.queryByText('Хоча б одна роль має лишитися')).toBeNull();
  });
});
