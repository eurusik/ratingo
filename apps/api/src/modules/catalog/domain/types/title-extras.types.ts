import { type ImageData } from '@/common/types';

import { type TitleStills } from './title-stills.types';

export interface TitleExtras {
  tagline: string | null;
  ageRating: string | null;
  usCertification: string | null;
  releaseDateYearOnly: boolean;
  mobileBackdrop: ImageData | null;
  stills: TitleStills | null;
}
