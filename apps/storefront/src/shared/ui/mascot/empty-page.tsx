import { cn } from '@ratingo/web-core/lib';
import { MascotCard, type MascotCardProps } from './mascot-card';

interface EmptyPageProps extends MascotCardProps {
  className?: string;
}

export function EmptyPage({ className, ...card }: EmptyPageProps) {
  return (
    <div className={cn('flex flex-1 flex-col justify-center py-8', className)}>
      <MascotCard {...card} />
    </div>
  );
}
