export class UnreadableBackupError extends Error {
  constructor(path: string, reason: string) {
    super(
      `Could not read ${path}${reason ? ` (${reason})` : ''}. ` +
        `Use a file made by "ratingo backup" or by pg_dump in custom format.`,
    );
    this.name = 'UnreadableBackupError';
  }
}
