'use client';

import type { ImageUrls } from '@/shared/api';
import { useTranslation } from '@/shared/i18n';
import type { HeroView } from '../model/hero-view';
import { DetailsHero } from './details-hero';
import { HeroBackdrop } from './hero-backdrop';
import { PageFrame } from './page-frame';

const PHONE = { pageWidth: 390, pageHeight: 430 };
const DESKTOP = { pageWidth: 1440, pageHeight: 640 };

const ACTIONS_PLACE = <div className="h-13 md:h-34" />;

interface BackdropPagePreviewProps {
  view: HeroView;
  image: ImageUrls;
}

export function BackdropPagePreview({ view, image }: BackdropPagePreviewProps) {
  const { dict, locale } = useTranslation();
  const copy = dict.fixPicture.preview;
  const page = (
    <main className="pt-(--page-top) md:page-container">
      <DetailsHero
        view={view}
        locale={locale}
        dict={{ details: dict.details, media: dict.media, release: dict.release }}
        backdrop={<HeroBackdrop url={image.medium} largeUrl={image.large} />}
        actions={ACTIONS_PLACE}
      />
    </main>
  );

  return (
    <div className="flex flex-col gap-4.5 md:grid md:grid-cols-[180px_minmax(0,1fr)] md:items-start md:gap-6">
      <section className="flex flex-col gap-2">
        <h3 className="text-[15px] font-bold">{copy.onPhone}</h3>
        <PageFrame
          {...PHONE}
          title={copy.onPhone}
          className="w-[58vw] max-w-58 rounded-[20px] md:w-full"
        >
          {page}
        </PageFrame>
      </section>
      <section className="flex flex-col gap-2">
        <h3 className="text-[15px] font-bold">{copy.onDesktop}</h3>
        <PageFrame {...DESKTOP} title={copy.onDesktop} className="w-full rounded-[14px]">
          {page}
        </PageFrame>
      </section>
    </div>
  );
}
