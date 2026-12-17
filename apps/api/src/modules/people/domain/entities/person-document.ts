import { type PersonBiography } from './person-biography';
import { type PersonCredit } from './person-credit';

export interface PersonDocumentProfile extends PersonBiography {
  alsoKnownAs: string[];
  knownForDepartment: string | null;
  birthday: string | null;
  deathday: string | null;
  placeOfBirth: string | null;
}

export interface PersonDocument {
  profile: PersonDocumentProfile;
  credits: PersonCredit[];
}
