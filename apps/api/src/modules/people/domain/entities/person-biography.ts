import { type BiographySource } from '../constants/biography.constants';

export interface PersonBiography {
  biography: string | null;
  biographyLanguage: string | null;
  biographySource: BiographySource | null;
  biographySourceUrl: string | null;
}
