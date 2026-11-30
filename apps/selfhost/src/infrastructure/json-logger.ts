type Level = 'info' | 'warn' | 'error';

export type LogFields = Record<string, unknown>;

export interface Logger {
  info(message: string, fields?: LogFields): void;
  warn(message: string, fields?: LogFields): void;
  error(message: string, error: unknown, fields?: LogFields): void;
}

const SERVICE = 'ratingo-selfhost';
const ENVIRONMENT = 'selfhost';

const errorFields = (error: unknown): LogFields =>
  error instanceof Error
    ? { error_name: error.name, error_message: error.message, error_stack: error.stack }
    : { error_message: String(error) };

export class JsonLogger implements Logger {
  constructor(
    private readonly context: string,
    private readonly write: (line: string) => void = (line) => process.stdout.write(`${line}\n`),
  ) {}

  info(message: string, fields: LogFields = {}): void {
    this.emit('info', message, fields);
  }

  warn(message: string, fields: LogFields = {}): void {
    this.emit('warn', message, fields);
  }

  error(message: string, error: unknown, fields: LogFields = {}): void {
    this.emit('error', message, { ...fields, ...errorFields(error) });
  }

  private emit(level: Level, message: string, fields: LogFields): void {
    this.write(
      JSON.stringify({
        ...fields,
        time: new Date().toISOString(),
        level,
        service: SERVICE,
        environment: ENVIRONMENT,
        context: this.context,
        message,
      }),
    );
  }
}
