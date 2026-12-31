import {
  Flag,
  Inbox,
  ListChecks,
  PencilLine,
  RefreshCw,
  RotateCcw,
  Zap,
  type LucideIcon,
} from 'lucide-react';
import { useTranslation } from '@/shared/i18n';
import { HighlightList } from '@/shared/ui';

const NOW = [
  { key: 'fix', icon: PencilLine, tone: 'bg-accent' },
  { key: 'publish', icon: Zap, tone: 'bg-green-600' },
  { key: 'refresh', icon: RefreshCw, tone: 'bg-amber-500' },
  { key: 'revert', icon: RotateCcw, tone: 'bg-violet-600' },
] as const satisfies { key: string; icon: LucideIcon; tone: string }[];

const LATER = [
  { key: 'review', icon: Inbox },
  { key: 'reports', icon: Flag },
  { key: 'seasons', icon: ListChecks },
] as const satisfies { key: string; icon: LucideIcon }[];

const GROUP_TITLE = 'text-sm font-bold text-muted';

export function ModeratorAbilities() {
  const { dict } = useTranslation();
  const { now, later } = dict.moderatorWelcome;

  return (
    <div className="flex flex-col gap-5">
      <section className="flex flex-col gap-3">
        <h3 className={GROUP_TITLE}>{now.title}</h3>
        <HighlightList highlights={NOW.map((ability) => ({ ...ability, ...now[ability.key] }))} />
      </section>
      <section className="flex flex-col gap-2.5 rounded-2xl bg-surface-secondary px-4 py-3.5">
        <h3 className={GROUP_TITLE}>{later.title}</h3>
        <ul role="list" className="flex flex-col gap-2.5">
          {LATER.map(({ key, icon: Icon }) => (
            <li key={key} className="flex items-center gap-3 text-[15px] leading-snug">
              <Icon aria-hidden className="size-4.5 shrink-0 text-muted" />
              {later[key]}
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
