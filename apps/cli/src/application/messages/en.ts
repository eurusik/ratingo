import { DOCKER_INSTALL_URL, HELP_URL, INSTALL_COMMAND, type Messages } from './messages';

const HELP = `Usage:
  ratingo start             start it (or install it if it is not there yet)
  ratingo stop              stop it, the data stays
  ratingo update            update to the new version
  ratingo backup [folder]   save a copy of the data into this folder
  ratingo restore <file>    bring the data back from a copy
  ratingo status            is it running and where to open it
  ratingo logs              what is going on inside
  ratingo version           which version is installed
  ratingo uninstall         remove Ratingo, the data stays

Examples:
  ratingo start
  ratingo backup ~/Documents
  ratingo restore ratingo-manual-20261201-030405.dump

Options:
  -y, --yes        do not ask for confirmation
  --no-input       never ask anything
  -q, --quiet      print only the result
  -h, --help       this help

Another port at install time: RATINGO_PORT=9000 ratingo start
Українською: RATINGO_LANG=uk ratingo help

Something is not working? ${HELP_URL}`;

export const en: Messages = {
  help: HELP,
  unknownCommand: (word) => `I do not know the command "${word}". All commands: ratingo help`,
  unknownOption: (word) => `I do not know the option "${word}". All options: ratingo help`,
  extraWord: (word) => `Extra word "${word}". The right way: ratingo help`,
  restoreNeedsFile: 'Tell me which file: ratingo restore <file>',

  dockerMissing: `Docker is needed. Install it: ${DOCKER_INSTALL_URL}`,
  dockerNotRunning: 'Docker is installed but not running. Start it and try again.',
  dockerNoPermission:
    'Docker does not let this program in. Add yourself to the docker group or run the command with sudo.',
  notInstalled: 'Ratingo is not installed yet. Run: ratingo start',
  isStopped: 'Ratingo is stopped. Run: ratingo start',

  notReadyYet:
    'Ratingo is still starting or waiting for its setup. Try again once ratingo status says it is running.',
  updateWasInterrupted:
    'The last update stopped halfway. Run ratingo start and I will put everything back in place.',

  downloading: 'Downloading Ratingo, the first time takes a few minutes',
  starting: 'Starting Ratingo.',
  waiting: 'Waiting for Ratingo to start',
  needsSetup: (url, code) => `One step left. Open ${url} and enter the code: ${code}`,
  needsSetupWithoutCode: (url) =>
    `One step left. Open ${url} and finish the setup. Find the code with: ratingo logs`,
  runningAt: (url) => `Ratingo is running: ${url}`,
  badgeRunning: 'running',
  badgeNeedsSetup: 'one step left',
  standingStarting: 'starting',
  standingStopped: 'stopped',
  standingMissing: 'not installed yet',
  labelAddress: 'Address',
  labelVersion: 'Version',
  labelOpen: 'Open',
  labelCode: 'Enter the code',
  codeIsInLogs: 'find it with: ratingo logs',
  stillStarting: 'Ratingo is still starting. See what is going on: ratingo logs',
  notOnPath: (commandPath, folder) =>
    `The command is here: ${commandPath}. To type just "ratingo", add ${folder} to PATH.`,
  stopping: 'Stopping Ratingo',
  stopped: 'Ratingo is stopped. The data stays where it is.',

  versionIs: (version) => `Ratingo ${version}`,
  commandVersionIs: (version) => `Ratingo CLI ${version}`,
  updatingCommand: 'Updating the Ratingo CLI',
  commandUpdated: (version) => `The Ratingo CLI is updated too: ${version}.`,
  commandUpdateIsManual: (version) =>
    `A newer Ratingo CLI is out (${version}). To update it, run this again: ${INSTALL_COMMAND}`,
  versionUnknown: 'Ratingo is installed, but the image does not say which version.',

  checkingForUpdate: 'Checking for a new version',
  downloadingUpdate: 'Downloading the new version',
  offline: 'Could not check for a new version (no internet?). Keeping the one you have.',
  cannotDownload: 'Could not download Ratingo. Check the internet and try again.',
  upToDate: 'You already have the newest version.',
  updating: 'There is a new version. Updating, the data stays where it is.',
  updated: 'Updated.',
  updateRolledBack:
    'The new version could not be started, so I put the previous one back. Ratingo works as before.',
  updateNotReady:
    'The new version is installed but has not started yet. The data is in place. See why: ratingo logs',
  updateNeedsDataFolder:
    'This container keeps its data inside itself, so an update would erase it. Save a copy first: ratingo backup',
  interruptedUpdateRepaired:
    'The last update stopped halfway. I put the previous version back in place.',

  portBusy: (port) =>
    `Port ${port} is already used by another program. Pick another: RATINGO_PORT=9000 ratingo start`,
  portBusyForExisting: (port) =>
    `Port ${port} is used by another program. Stop it and run again: ratingo start`,
  diskFull: 'The disk is full. Free some space and try again.',
  dockerSaid: (lastLine) => `Docker could not do this: ${lastLine}`,

  savingBackup: 'Saving a copy of the data',
  backupSaved: (path) => `Copy saved: ${path}`,
  backupNeedsUpdate: 'This version cannot make or restore copies yet. Update first: ratingo update',
  backupPathUnknown: 'Ratingo made a copy but did not say where. See: ratingo logs',
  folderMissing: (folder) => `I cannot see the folder ${folder}`,

  fileMissing: (file) => `I cannot see the file ${file}`,
  restoreQuestion: (file) =>
    `The data in Ratingo will be replaced with the data in ${file}. The current data is saved first, so this can be undone. Continue? [y/N] `,
  restoring: 'Restoring. Ratingo will restart.',
  restoreDone: 'Done. The data from the file is back.',
  restoreUndo: (previousFile) =>
    `Changed your mind? The data from before is in this folder. Bring it back: ratingo restore ${previousFile}`,
  previousDataStayedInside: (previousFile) =>
    `The data from before could not be put into this folder. It is still inside Ratingo: /data/backups/${previousFile}`,
  restoreFailed: 'The restore did not work. The data is as it was. See why: ratingo logs',
  restoreStillPending:
    'The restore did not finish, but it is scheduled: the data will be replaced the next time Ratingo starts.',
  restoredButNotUp:
    'The data from the file is back, but Ratingo did not start after it. See why: ratingo logs',
  restoreUnclear:
    'Ratingo has not said yet whether the restore went through. Check in a minute: ratingo status, and look for the reason with: ratingo logs',

  uninstallQuestion:
    'Remove Ratingo from this computer? The data stays and can be started again. Continue? [y/N] ',
  uninstallWithDataQuestion:
    'This Ratingo keeps its data inside the container, so removing it deletes the data too. Save a copy first: ratingo backup. Remove everything? [y/N] ',
  uninstalledWithData: 'Ratingo is removed, together with the data it kept inside the container.',
  uninstalled: (dataLocation) => `Ratingo is removed. The data is still here: ${dataLocation}`,
  deleteVolumeHint: (volume) => `Delete the data for good too: docker volume rm ${volume}`,
  removeCommandHint: (commandPath) => `Remove this command: delete the file ${commandPath}`,

  needsYes: 'This needs a confirmation. To skip the question, add --yes',
  cancelled: 'Nothing was changed.',
  interrupted: 'Interrupted.',
  finishingStep: 'Interrupting. Finishing the current step so that nothing breaks.',
  unexpected: (detail) => `Something unexpected happened: ${detail}. Please report it: ${HELP_URL}`,
  yesAnswers: ['y', 'yes'],
};
