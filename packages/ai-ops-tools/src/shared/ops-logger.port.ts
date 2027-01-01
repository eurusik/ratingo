export interface OpsLogger {
  warn(message: string): void;
  debug?(message: string): void;
}

export const SILENT_LOGGER: OpsLogger = { warn: () => undefined };
