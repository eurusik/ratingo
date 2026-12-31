import { cn } from '@ratingo/web-core/lib';
import { FLAGS } from './flags';

type FlagSize = 'caption' | 'list';

const FLAG_SIZE: Record<FlagSize, string> = {
  caption: 'h-3.75 w-5 rounded text-[9px] leading-[15px]',
  list: 'h-4.5 w-6 rounded-sm text-[10px] leading-[18px]',
};

interface LanguageFlagProps {
  language: string;
  size?: FlagSize;
}

export function LanguageFlag({ language, size = 'caption' }: LanguageFlagProps) {
  const flag = FLAGS[language];
  const frame = cn('m-0 block shrink-0 overflow-hidden ring-1 ring-border', FLAG_SIZE[size]);

  if (!flag) {
    return (
      <span
        aria-hidden
        className={cn(frame, 'bg-default text-center font-bold text-foreground uppercase')}
      >
        {language.slice(0, 2)}
      </span>
    );
  }
  return (
    <svg aria-hidden viewBox="0 0 20 15" className={frame}>
      {flag}
    </svg>
  );
}
