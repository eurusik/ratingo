import { MascotCard, type MascotCardProps } from './mascot-card';

export function EmptyPage(card: MascotCardProps) {
  return (
    <div className="flex flex-1 flex-col justify-center py-8">
      <MascotCard {...card} />
    </div>
  );
}
