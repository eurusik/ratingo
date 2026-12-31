const BACKDROP_WIDTH = 1280;
const BACKDROP_HEIGHT = 720;

interface BackdropPictureProps {
  url: string;
  placeholderUrl?: string;
  className?: string;
  isPriority?: boolean;
}

export function BackdropPicture({
  url,
  placeholderUrl,
  className = '',
  isPriority = false,
}: BackdropPictureProps) {
  return (
    <picture>
      <img
        src={url}
        alt=""
        width={BACKDROP_WIDTH}
        height={BACKDROP_HEIGHT}
        decoding="sync"
        fetchPriority={isPriority ? 'high' : 'auto'}
        style={
          placeholderUrl ? { backgroundImage: `url(${JSON.stringify(placeholderUrl)})` } : undefined
        }
        className={`absolute inset-0 size-full bg-cover object-cover ${className}`}
      />
    </picture>
  );
}
