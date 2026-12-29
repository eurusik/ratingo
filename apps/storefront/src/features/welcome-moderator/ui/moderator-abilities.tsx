import { Flag, Inbox, ListChecks, PencilLine, RotateCcw, Zap, type LucideIcon } from 'lucide-react';
import { useTranslation } from '@/shared/i18n';

const NOW = [
  { key: 'fix', icon: PencilLine, tone: 'bg-accent' },
  { key: 'publish', icon: Zap, tone: 'bg-green-600' },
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
        <ul role="list" className="flex flex-col gap-3.5">
          {NOW.map(({ key, icon: Icon, tone }) => (
            <li key={key} className="flex items-start gap-3.5">
              <span
                aria-hidden
                className={`flex size-10 shrink-0 items-center justify-center rounded-xl text-white ${tone}`}
              >
                <Icon className="size-5" strokeWidth={2} />
              </span>
              <span className="flex min-w-0 flex-col gap-0.5 pt-px">
                <span className="text-base font-bold text-foreground">{now[key].title}</span>
                <span className="text-sm leading-snug text-muted">{now[key].text}</span>
              </span>
            </li>
          ))}
        </ul>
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
