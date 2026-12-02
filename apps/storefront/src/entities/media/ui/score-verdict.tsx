import { cn } from '@ratingo/web-core/lib';
import { useTranslation } from '@/shared/i18n';
import { formatScore } from '@/shared/lib';
import { ratingVerdict, type RatingVerdict } from '../model/score';

const VERDICT_TEXT: Record<RatingVerdict, string> = {
  good: 'text-success',
  mixed: 'text-warning',
  bad: 'text-danger',
};

export function ScoreVerdict({ score }: { score: number }) {
  const { dict, locale } = useTranslation();
  const verdict = ratingVerdict(score);

  return (
    <span className="flex items-baseline gap-1.5 text-[13px] text-muted md:text-sm">
      <b className={cn('font-bold tabular-nums', VERDICT_TEXT[verdict])}>
        {formatScore(locale, score)}
      </b>
      {dict.rating.verdict[verdict]}
    </span>
  );
}
