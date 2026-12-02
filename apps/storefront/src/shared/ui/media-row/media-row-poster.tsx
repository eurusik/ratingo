import Image from 'next/image';
import { cn } from '@ratingo/web-core/lib';

export const MEDIA_ROW_POSTER = 'h-[90px] w-[60px] rounded-[10px] md:h-24 md:w-16';

export const SHEET_POSTER = 'h-15 w-10 rounded-lg';

interface MediaRowPosterProps {
  imageUrl?: string;
  isEager?: boolean;
  className?: string;
}

export function MediaRowPoster({
  imageUrl,
  isEager = false,
  className = MEDIA_ROW_POSTER,
}: MediaRowPosterProps) {
  return (
    <span
      aria-hidden
      className={cn('poster-outline shrink-0 overflow-hidden bg-default', className)}
    >
      {imageUrl ? (
        <Image
          unoptimized
          src={imageUrl}
          alt=""
          width={128}
          height={192}
          loading={isEager ? 'eager' : 'lazy'}
          className="size-full object-cover"
        />
      ) : null}
    </span>
  );
}
