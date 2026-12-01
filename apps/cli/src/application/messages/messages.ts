export const HELP_URL = 'https://github.com/eurusik/ratingo/issues';
export const DOCKER_INSTALL_URL = 'https://docs.docker.com/get-docker/';
export const INSTALL_COMMAND =
  'curl -fsSL https://github.com/eurusik/ratingo/releases/latest/download/install.sh | sh';

export interface Messages {
  help: string;
  unknownCommand(word: string): string;
  unknownOption(word: string): string;
  extraWord(word: string): string;
  restoreNeedsFile: string;

  dockerMissing: string;
  dockerNotRunning: string;
  dockerNoPermission: string;
  notInstalled: string;
  isStopped: string;
  notReadyYet: string;
  updateWasInterrupted: string;

  downloading: string;
  starting: string;
  waiting: string;
  needsSetup(url: string, code: string): string;
  needsSetupWithoutCode(url: string): string;
  runningAt(url: string): string;
  badgeRunning: string;
  badgeNeedsSetup: string;
  standingStarting: string;
  standingStopped: string;
  standingMissing: string;
  labelAddress: string;
  labelVersion: string;
  labelOpen: string;
  labelCode: string;
  codeIsInLogs: string;
  stillStarting: string;
  notOnPath(commandPath: string, folder: string): string;
  stopping: string;
  stopped: string;

  versionIs(version: string): string;
  versionUnknown: string;
  commandVersionIs(version: string): string;
  updatingCommand: string;
  commandUpdated(version: string): string;
  commandUpdateIsManual(version: string): string;

  checkingForUpdate: string;
  downloadingUpdate: string;
  offline: string;
  cannotDownload: string;
  upToDate: string;
  updating: string;
  updated: string;
  updateRolledBack: string;
  updateNotReady: string;
  updateNeedsDataFolder: string;
  interruptedUpdateRepaired: string;

  portBusy(port: string): string;
  portBusyForExisting(port: string): string;
  diskFull: string;
  dockerSaid(lastLine: string): string;

  savingBackup: string;
  backupSaved(path: string): string;
  backupNeedsUpdate: string;
  backupPathUnknown: string;
  folderMissing(folder: string): string;

  fileMissing(file: string): string;
  restoreQuestion(file: string): string;
  restoring: string;
  restoreDone: string;
  restoreUndo(previousFile: string): string;
  previousDataStayedInside(previousFile: string): string;
  restoreFailed: string;
  restoreUnclear: string;
  restoreStillPending: string;
  restoredButNotUp: string;

  uninstallQuestion: string;
  uninstallWithDataQuestion: string;
  uninstalledWithData: string;
  uninstalled(dataLocation: string): string;
  deleteVolumeHint(volume: string): string;
  removeCommandHint(commandPath: string): string;

  needsYes: string;
  cancelled: string;
  interrupted: string;
  finishingStep: string;
  unexpected(detail: string): string;
  yesAnswers: readonly string[];
}
