import { type TmdbKeyProblem } from '../domain/setup-form';
import { type ProviderKeys, type SelfhostSettings } from '../domain/settings';

export interface SettingsStore {
  read(): Promise<SelfhostSettings | null>;
  write(settings: SelfhostSettings): Promise<void>;
}

export interface SetupRequest {
  keys: ProviderKeys;
  siteUrl: string;
}

export type SetupPrompt = () => Promise<SetupRequest>;

export type FindTmdbKeyProblem = (apiKey: string) => Promise<TmdbKeyProblem | null>;

export type Environment = Readonly<Record<string, string | undefined>>;
