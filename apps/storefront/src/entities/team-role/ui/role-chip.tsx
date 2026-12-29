'use client';

import { Chip } from '@heroui/react';
import { useTranslation } from '@/shared/i18n';
import { ROLE_ICONS } from '../model/role-icons';
import type { TeamRole } from '../model/team-role';

export function RoleChip({ role }: { role: TeamRole }) {
  const { dict } = useTranslation();
  const Icon = ROLE_ICONS[role];
  return (
    <Chip
      variant="soft"
      color={role === 'admin' ? 'danger' : 'accent'}
      className="shrink-0 gap-1 font-semibold"
    >
      <Icon aria-hidden className="size-3.5" strokeWidth={2.4} />
      {dict.profile.roles[role]}
    </Chip>
  );
}
