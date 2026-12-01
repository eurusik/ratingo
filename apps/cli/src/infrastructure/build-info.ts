declare const RATINGO_CLI_VERSION: string | undefined;
declare const RATINGO_CLI_ASSET: string | undefined;

export const builtVersion = (): string | null =>
  typeof RATINGO_CLI_VERSION === 'string' ? RATINGO_CLI_VERSION : null;

export const builtAsset = (): string | null =>
  typeof RATINGO_CLI_ASSET === 'string' ? RATINGO_CLI_ASSET : null;
