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

  it('tells assistive tech why a switch is locked without showing it', () => {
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
    expect(screen.getByText('Хоча б одна роль має лишитися', { exact: false })).toHaveClass(
      'sr-only',
    );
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
  });
});
