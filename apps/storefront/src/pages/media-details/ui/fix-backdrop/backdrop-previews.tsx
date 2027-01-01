'use client';

import { useEffect, useState, type ReactNode } from 'react';
import { HeroBanner } from '@/widgets/hero-banner';
import type { ImageUrls } from '@/shared/api';
import { wideBackdropUrl } from '@/shared/config';
import { useTranslation } from '@/shared/i18n';
import type { Screen } from '@/pages/media-details/model/fix-backdrop/backdrop-plan';
import type { HeroView } from '@/pages/media-details/model/hero-view';
import { DetailsHero } from '../details-hero';
import { HeroBackdrop } from '../hero-backdrop';
import { PageFrame } from '../page-frame';

interface FrameSize {
  pageWidth: number;
  pageHeight: number;
}

const PAGE_FRAME: Record<Screen, FrameSize> = {
  phone: { pageWidth: 390, pageHeight: 430 },
  desktop: { pageWidth: 1440, pageHeight: 640 },
};

const HOME_FRAME: Record<Screen, FrameSize> = {
  phone: { pageWidth: 390, pageHeight: 432 },
  desktop: { pageWidth: 1328, pageHeight: 480 },
};

const CORNERS: Record<Screen, string> = { phone: 'rounded-[20px]', desktop: 'rounded-[14px]' };

const ROWS: Record<Screen, string> = { phone: 'flex gap-3', desktop: 'flex flex-col gap-3' };

const ACTIONS_PLACE = <div className="h-13 md:h-34" />;

function urlOn(screen: Screen, { large }: ImageUrls): string {
  return screen === 'desktop' ? wideBackdropUrl(large) : large;
}

async function download(url: string): Promise<void> {
  const picture = new Image();
  picture.src = url;
  await picture.decode();
}

function useDownloadedImage(screen: Screen, image: ImageUrls): ImageUrls | undefined {
  const [downloaded, setDownloaded] = useState<ImageUrls>();
  const url = urlOn(screen, image);
  const isShown = downloaded !== undefined && urlOn(screen, downloaded) === url;

  useEffect(() => {
    if (isShown) return undefined;
    let isStale = false;
    const show = () => {
      if (!isStale) setDownloaded(image);
    };
    download(url).then(show, show);
    return () => {
      isStale = true;
    };
  }, [url, image, isShown]);

  return downloaded;
}

interface PreviewProps {
  view: HeroView;
  image: ImageUrls;
}

function PagePreview({ view, image }: PreviewProps) {
  const { dict, locale } = useTranslation();

  return (
    <main className="pt-(--page-top) md:page-container">
      <DetailsHero
        view={view}
        locale={locale}
        dict={{ details: dict.details, media: dict.media, release: dict.release }}
        backdrop={<HeroBackdrop url={image.large} />}
        actions={ACTIONS_PLACE}
      />
    </main>
  );
}

interface HomePreviewProps extends PreviewProps {
  overview?: string;
}

function HomePreview({ view, image, overview }: HomePreviewProps) {
  const { home } = useTranslation().dict.fixBackdrop.previews;
  const ratingFrom = (source: 'imdb' | 'rtCritics') =>
    view.externalRatings.find((rating) => rating.source === source)?.value;

  return (
    <HeroBanner
      hero={{
        ...view,
        overview,
        backdropUrl: image.large,
        imdbRating: ratingFrom('imdb'),
        criticsPercent: ratingFrom('rtCritics'),
      }}
      label={home}
    />
  );
}

interface FramedPreviewProps {
  screen: Screen;
  size: FrameSize;
  label: string;
  children: ReactNode;
}

function FramedPreview({ screen, size, label, children }: FramedPreviewProps) {
  return (
    <figure className="flex min-w-0 flex-1 flex-col gap-1.5">
      <PageFrame {...size} title={label} className={`w-full ${CORNERS[screen]}`}>
        {children}
      </PageFrame>
      <figcaption className="text-[13px] text-muted">{label}</figcaption>
    </figure>
  );
}

interface BackdropPreviewsProps extends HomePreviewProps {
  screen: Screen;
}

export function BackdropPreviews({ screen, view, image, overview }: BackdropPreviewsProps) {
  const copy = useTranslation().dict.fixBackdrop.previews;
  const downloaded = useDownloadedImage(screen, image);
  const arriving = (preview: (ready: ImageUrls) => ReactNode) =>
    downloaded ? (
      <div key={downloaded.large} className="motion-safe:animate-fade-in">
        {preview(downloaded)}
      </div>
    ) : null;

  return (
    <div className={ROWS[screen]}>
      <FramedPreview screen={screen} size={PAGE_FRAME[screen]} label={copy.page}>
        {arriving((ready) => (
          <PagePreview view={view} image={ready} />
        ))}
      </FramedPreview>
      <FramedPreview screen={screen} size={HOME_FRAME[screen]} label={copy.home}>
        {arriving((ready) => (
          <HomePreview view={view} image={ready} overview={overview} />
        ))}
      </FramedPreview>
    </div>
  );
}
