import { ChevronLeft, Ellipsis } from 'lucide-react';
import { cn } from '@ratingo/web-core/lib';
import {
  GLASS_BUTTON,
  GLASS_BUTTON_RESTING,
  MORE_ICON,
  TOP_BAR_FRAME,
  TOP_BAR_RESTING,
  TOP_BAR_ROW,
} from './glass-top-bar-layout';

export function GlassTopBarSkeleton() {
  return (
    <div aria-hidden data-top-bar className={cn(TOP_BAR_FRAME, TOP_BAR_RESTING)}>
      <div className={cn(TOP_BAR_ROW, 'justify-between')}>
        <span className={cn(GLASS_BUTTON, GLASS_BUTTON_RESTING)}>
          <ChevronLeft className="size-6" />
        </span>
        <span className={cn(GLASS_BUTTON, GLASS_BUTTON_RESTING)}>
          <Ellipsis className={MORE_ICON} />
        </span>
      </div>
    </div>
  );
}
