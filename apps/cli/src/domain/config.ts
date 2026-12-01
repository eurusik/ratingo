export type Environment = Readonly<Record<string, string | undefined>>;

export type Language = 'uk' | 'en';

export interface CliConfig {
  containerName: string;
  image: string;
  imageIsChosen: boolean;
  port: string;
  volume: string;
  language: Language;
  releasesUrl: string;
  updatesCommand: boolean;
  waitSeconds: number;
  pollSeconds: number;
}

const DEFAULT_CONTAINER_NAME = 'ratingo';
const DEFAULT_IMAGE = 'ghcr.io/eurusik/ratingo:latest';
const DEFAULT_PORT = '8080';
const DEFAULT_RELEASES_URL = 'https://github.com/eurusik/ratingo/releases/latest/download';
const SWITCHED_OFF = 'off';
const DEFAULT_WAIT_SECONDS = 600;
const DEFAULT_POLL_SECONDS = 2;

const ENGLISH_PREFIX = 'en';
const TRAILING_SLASHES = /\/+$/;

const setOr = (value: string | undefined, fallback: string): string =>
  value === undefined || value.trim() === '' ? fallback : value.trim();

const positiveOr = (value: string | undefined, fallback: number): number => {
  const seconds = Number(value);
  return value !== undefined && Number.isFinite(seconds) && seconds > 0 ? seconds : fallback;
};

const languageFrom = (value: string | undefined): Language =>
  value?.trim().toLowerCase().startsWith(ENGLISH_PREFIX) ? 'en' : 'uk';

export const configFrom = (env: Environment): CliConfig => {
  const containerName = setOr(env.RATINGO_NAME, DEFAULT_CONTAINER_NAME);
  return {
    containerName,
    image: setOr(env.RATINGO_IMAGE, DEFAULT_IMAGE),
    imageIsChosen: setOr(env.RATINGO_IMAGE, '') !== '',
    port: setOr(env.RATINGO_PORT, DEFAULT_PORT),
    volume: setOr(env.RATINGO_VOLUME, containerName),
    language: languageFrom(env.RATINGO_LANG),
    releasesUrl: setOr(env.RATINGO_CLI_RELEASES, DEFAULT_RELEASES_URL).replace(
      TRAILING_SLASHES,
      '',
    ),
    updatesCommand: env.RATINGO_CLI_UPDATE?.trim().toLowerCase() !== SWITCHED_OFF,
    waitSeconds: positiveOr(env.RATINGO_WAIT_SECONDS, DEFAULT_WAIT_SECONDS),
    pollSeconds: positiveOr(env.RATINGO_POLL_SECONDS, DEFAULT_POLL_SECONDS),
  };
};
