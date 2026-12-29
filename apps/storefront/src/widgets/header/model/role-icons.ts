import { Crown, ShieldCheck, type LucideIcon } from 'lucide-react';
import type { TeamRole } from './team-role';

export const ROLE_ICONS: Record<TeamRole, LucideIcon> = {
  admin: Crown,
  moderator: ShieldCheck,
};
