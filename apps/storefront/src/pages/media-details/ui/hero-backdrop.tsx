import { BackdropPicture, DETAILS_HERO_BLEED, DownscaledBlur } from '@/shared/ui';
import { DETAILS_REVEAL } from '../model/details-reveal';
import { DETAILS_HERO_BLUR_MASK, DETAILS_HERO_FADE } from './details-hero-grid';

const DETAILS_BACKDROP_FOCUS = 'bg-top object-top md:bg-[center_25%] md:object-[center_25%]';

interface HeroBackdropProps {
  url?: string;
  mobileUrl?: string;
  placeholderUrl?: string;
}

export function HeroBackdrop({ url, mobileUrl, placeholderUrl }: HeroBackdropProps) {
  return (
    <div {...DETAILS_REVEAL} aria-hidden className={DETAILS_HERO_BLEED}>
      {url ? (
        <>
          <div className="absolute inset-x-0 top-0 bottom-2">
            <BackdropPicture
              url={url}
              mobileUrl={mobileUrl}
              placeholderUrl={placeholderUrl}
              className={DETAILS_BACKDROP_FOCUS}
              isPriority
            />
          </div>
          <div
            className={`absolute inset-x-0 top-0 bottom-2 overflow-hidden ${DETAILS_HERO_BLUR_MASK}`}
          >
            <DownscaledBlur>
              <BackdropPicture
                url={url}
                mobileUrl={mobileUrl}
                placeholderUrl={placeholderUrl}
                className={`scale-110 ${DETAILS_BACKDROP_FOCUS}`}
              />
            </DownscaledBlur>
          </div>
        </>
      ) : null}
      <div className={`absolute inset-0 ${DETAILS_HERO_FADE}`} />
      <div className="md:hero-fade-side absolute inset-0" />
    </div>
  );
}
