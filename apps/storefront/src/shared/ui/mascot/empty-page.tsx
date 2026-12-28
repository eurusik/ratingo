import { cn } from '@ratingo/web-core/lib';
import { MascotCard, type MascotCardProps } from './mascot-card';

interface EmptyPageProps extends MascotCardProps {
  className?: string;
}

const STAGE = '[--mascot-stage:244px] md:[--mascot-stage:300px]';

export function EmptyPage({ className, ...card }: EmptyPageProps) {
  return (
    <div className={cn('flex-1 pt-4 pb-8 md:pt-8', STAGE, className)}>
      <MascotCard {...card} />
    </div>
  );
}
