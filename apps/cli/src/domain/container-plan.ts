import { type CliConfig, type Environment } from './config';

export const SETTINGS_FROM_SHELL = [
  'TMDB_API_KEY',
  'TRAKT_CLIENT_ID',
  'OMDB_API_KEY',
  'MDBLIST_API_KEY',
  'SITE_URL',
  'RATINGO_NIGHTLY_BACKUPS',
  'RATINGO_UPDATE_BACKUP',
] as const;

const SETTINGS_KEPT_ON_UPDATE: readonly string[] = [
  ...SETTINGS_FROM_SHELL,
  'RATINGO_UID',
  'RATINGO_GID',
];

const PREVIOUS_SUFFIX = '-previous';

export type Settings = Readonly<Record<string, string>>;

export interface PortBinding {
  hostAddress: string | null;
  hostPort: string;
}

export interface DataMount {
  kind: 'volume' | 'folder';
  source: string;
}

export interface ContainerDescription {
  running: boolean;
  image: string;
  imageId: string;
  version: string | null;
  settings: Settings;
  port: PortBinding | null;
  data: DataMount | null;
}

export interface ContainerPlan {
  name: string;
  image: string;
  port: PortBinding;
  data: DataMount;
  settings: Settings;
}

const only = (settings: Environment, names: readonly string[]): Settings =>
  Object.fromEntries(
    names.flatMap((name) => {
      const value = settings[name];
      return value === undefined ? [] : [[name, value]];
    }),
  );

const defaultPort = (config: CliConfig): PortBinding => ({
  hostAddress: null,
  hostPort: config.port,
});

const defaultData = (config: CliConfig): DataMount => ({ kind: 'volume', source: config.volume });

export const portOf = (config: CliConfig, existing: ContainerDescription | null): PortBinding =>
  existing?.port ?? defaultPort(config);

export const dataOf = (config: CliConfig, existing: ContainerDescription): DataMount =>
  existing.data ?? defaultData(config);

export const planNewInstall = (config: CliConfig, shell: Environment): ContainerPlan => ({
  name: config.containerName,
  image: config.image,
  port: defaultPort(config),
  data: defaultData(config),
  settings: only(shell, SETTINGS_FROM_SHELL),
});

export const imageToFollow = (config: CliConfig, existing: ContainerDescription): string =>
  config.imageIsChosen || existing.image === '' ? config.image : existing.image;

export const planReplacement = (
  config: CliConfig,
  existing: ContainerDescription,
): ContainerPlan => ({
  name: config.containerName,
  image: imageToFollow(config, existing),
  port: portOf(config, existing),
  data: dataOf(config, existing),
  settings: only(existing.settings, SETTINGS_KEPT_ON_UPDATE),
});

export const previousNameOf = (containerName: string): string =>
  `${containerName}${PREVIOUS_SUFFIX}`;
