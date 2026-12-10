export interface CreditedPerson {
  tmdbId: number;
  name: string;
  originalName: string | null;
  profilePath: string | null;
}

export interface TitleCastCredit extends CreditedPerson {
  position: number;
  characters: readonly string[];
  billingOrder: number | null;
  episodeCount: number | null;
}

export interface TitleCrewCredit extends CreditedPerson {
  position: number;
  department: string | null;
  job: string;
  episodeCount: number | null;
}

export interface TitleCredits {
  cast: readonly TitleCastCredit[];
  crew: readonly TitleCrewCredit[];
}

export interface TitleCreditsRecord {
  mediaItemId: string;
  fullCreditsStored: boolean;
  totalEpisodes: number | null;
  credits: TitleCredits;
}

export interface CastEntry extends CreditedPerson {
  character: string | null;
  episodeCount: number | null;
}

export interface MovieCastGroups {
  main: CastEntry[];
  other: CastEntry[];
}

export interface ShowCastGroups {
  main: CastEntry[];
  recurring: CastEntry[];
  guest: CastEntry[];
  mainByBilling: boolean;
}

interface CrewJob {
  code: string;
  episodeCount: number | null;
}

export interface CrewEntry extends CreditedPerson {
  jobs: CrewJob[];
}

export interface CrewDepartment {
  department: string;
  people: CrewEntry[];
}

export interface CrewGroups {
  keyPeople: CrewEntry[];
  producers: CrewEntry[];
  otherDepartments: CrewDepartment[];
}

export interface CreditCounts {
  castCount: number;
  crewCount: number;
}

export type MovieCastPage = CreditCounts & MovieCastGroups;
export type ShowCastPage = CreditCounts & ShowCastGroups;
export type CrewPage = CreditCounts & CrewGroups;
