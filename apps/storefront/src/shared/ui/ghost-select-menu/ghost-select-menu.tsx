'use client';

import type { ReactNode } from 'react';
import { Button, Description, Dropdown, Label, type Selection } from '@heroui/react';
import { ChevronDown } from 'lucide-react';

export interface GhostSelectOption<T extends string> {
  id: T;
  label: string;
  hint?: string;
}

interface GhostSelectMenuProps<T extends string> {
  label: string;
  options: readonly GhostSelectOption<T>[];
  value: T;
  onChange: (next: T) => void;
  icon?: ReactNode;
  popoverClassName?: string;
}

export function GhostSelectMenu<T extends string>({
  label,
  options,
  value,
  onChange,
  icon,
  popoverClassName,
}: GhostSelectMenuProps<T>) {
  const selected = options.find((option) => option.id === value);

  const changeSelection = (selection: Selection) => {
    if (selection === 'all') return;
    const next = options.find((option) => selection.has(option.id));
    if (next && next.id !== value) onChange(next.id);
  };

  return (
    <Dropdown>
      <Button
        variant="ghost"
        size="sm"
        aria-label={selected ? `${label}: ${selected.label}` : label}
        className="min-h-tap shrink-0 gap-1.5 px-2 font-semibold"
      >
        {icon}
        {selected?.label}
        <ChevronDown aria-hidden className="size-4" />
      </Button>
      <Dropdown.Popover placement="bottom end" className={popoverClassName}>
        <Dropdown.Menu
          aria-label={label}
          selectionMode="single"
          disallowEmptySelection
          selectedKeys={[value]}
          onSelectionChange={changeSelection}
        >
          {options.map((option) => (
            <Dropdown.Item key={option.id} id={option.id} textValue={option.label}>
              {option.hint ? (
                <div className="flex flex-col">
                  <Label>{option.label}</Label>
                  <Description>{option.hint}</Description>
                </div>
              ) : (
                <Label>{option.label}</Label>
              )}
              <Dropdown.ItemIndicator />
            </Dropdown.Item>
          ))}
        </Dropdown.Menu>
      </Dropdown.Popover>
    </Dropdown>
  );
}
