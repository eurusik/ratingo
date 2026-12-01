import { DOCKER_INSTALL_URL, HELP_URL, INSTALL_COMMAND, type Messages } from './messages';

const HELP = `Як користуватись:
  ratingo start             запустити (або встановити, якщо ще немає)
  ratingo stop              зупинити, дані лишаються
  ratingo update            оновити до нової версії
  ratingo backup [тека]     зберегти копію даних у цю теку
  ratingo restore <файл>    повернути дані з копії
  ratingo status            чи працює і де відкрити
  ratingo logs              що відбувається всередині
  ratingo version           яка версія встановлена
  ratingo uninstall         прибрати Ratingo, дані лишаються

Приклади:
  ratingo start
  ratingo backup ~/Documents
  ratingo restore ratingo-manual-20261201-030405.dump

Додатково:
  -y, --yes        не питати підтвердження
  --no-input       ніколи нічого не питати
  -q, --quiet      показувати тільки результат
  -h, --help       ця довідка

Інший порт при встановленні: RATINGO_PORT=9000 ratingo start
English: RATINGO_LANG=en ratingo help

Щось не працює? ${HELP_URL}`;

export const uk: Messages = {
  help: HELP,
  unknownCommand: (word) => `Не знаю команди «${word}». Усі команди: ratingo help`,
  unknownOption: (word) => `Не знаю прапорця «${word}». Усі прапорці: ratingo help`,
  extraWord: (word) => `Зайве слово «${word}». Як правильно: ratingo help`,
  restoreNeedsFile: 'Скажи, з якого файлу: ratingo restore <файл>',

  dockerMissing: `Потрібен Docker. Встанови його: ${DOCKER_INSTALL_URL}`,
  dockerNotRunning: 'Docker встановлений, але не запущений. Запусти його і спробуй ще раз.',
  dockerNoPermission:
    'Docker не дає цій програмі доступу. Додай себе в групу docker або запусти команду через sudo.',
  notInstalled: 'Ratingo ще не встановлений. Запусти: ratingo start',
  isStopped: 'Ratingo зупинений. Запусти: ratingo start',

  notReadyYet:
    'Ratingo ще запускається або чекає на налаштування. Спробуй, коли ratingo status покаже, що він працює.',
  updateWasInterrupted:
    'Минуле оновлення обірвалось посередині. Запусти ratingo start, і я поверну все на місце.',

  downloading: 'Завантажую Ratingo, перший раз це кілька хвилин',
  starting: 'Запускаю Ratingo.',
  waiting: 'Чекаю, поки Ratingo запуститься',
  needsSetup: (url, code) => `Лишився один крок. Відкрий ${url} і введи код: ${code}`,
  needsSetupWithoutCode: (url) =>
    `Лишився один крок. Відкрий ${url} і пройди налаштування. Код шукай тут: ratingo logs`,
  runningAt: (url) => `Ratingo працює: ${url}`,
  badgeRunning: 'працює',
  badgeNeedsSetup: 'лишився один крок',
  standingStarting: 'запускається',
  standingStopped: 'зупинений',
  standingMissing: 'ще не встановлений',
  labelAddress: 'Адреса',
  labelVersion: 'Версія',
  labelOpen: 'Відкрий',
  labelCode: 'Введи код',
  codeIsInLogs: 'шукай тут: ratingo logs',
  stillStarting: 'Ratingo досі запускається. Подивись, що відбувається: ratingo logs',
  notOnPath: (commandPath, folder) =>
    `Команда лежить тут: ${commandPath}. Щоб писати просто «ratingo», додай ${folder} у PATH.`,
  stopping: 'Зупиняю Ratingo',
  stopped: 'Ratingo зупинено. Дані лишились на місці.',

  versionIs: (version) => `Ratingo ${version}`,
  versionUnknown: 'Ratingo встановлений, але версію не вказано в образі.',
  commandVersionIs: (version) => `Ratingo CLI ${version}`,
  updatingCommand: 'Оновлюю Ratingo CLI',
  commandUpdated: (version) => `Ratingo CLI теж оновлено: ${version}.`,
  commandUpdateIsManual: (version) =>
    `Вийшов новіший Ratingo CLI (${version}). Щоб оновити його, виконай ще раз: ${INSTALL_COMMAND}`,

  checkingForUpdate: 'Перевіряю, чи є нова версія',
  downloadingUpdate: 'Завантажую нову версію',
  offline: 'Не вдалося перевірити нову версію (немає інтернету?). Лишаю ту, що є.',
  cannotDownload: 'Не вдалося завантажити Ratingo. Перевір інтернет і спробуй ще раз.',
  upToDate: 'У тебе вже найновіша версія.',
  updating: 'Є нова версія. Оновлюю, дані лишаються на місці.',
  updated: 'Оновлено.',
  updateRolledBack:
    'Нову версію не вдалося запустити, тому я повернув попередню. Ratingo працює як раніше.',
  updateNotReady:
    'Нова версія встановлена, але ще не запустилась. Дані на місці. Подивись причину: ratingo logs',
  updateNeedsDataFolder:
    'У цього контейнера дані лежать усередині нього, тож оновлення їх зітре. Спершу збережи копію: ratingo backup',
  interruptedUpdateRepaired:
    'Минуле оновлення обірвалось посередині. Я повернув попередню версію на місце.',

  portBusy: (port) =>
    `Порт ${port} уже зайнятий іншою програмою. Обери інший: RATINGO_PORT=9000 ratingo start`,
  portBusyForExisting: (port) =>
    `Порт ${port} зайнятий іншою програмою. Зупини її і запусти ще раз: ratingo start`,
  diskFull: 'На диску закінчилось місце. Звільни трохи і спробуй ще раз.',
  dockerSaid: (lastLine) => `Docker не зміг це зробити: ${lastLine}`,

  savingBackup: 'Зберігаю копію даних',
  backupSaved: (path) => `Копію збережено: ${path}`,
  backupNeedsUpdate:
    'Ця версія ще не вміє робити й повертати копії. Спочатку онови: ratingo update',
  backupPathUnknown: 'Ratingo зробив копію, але не сказав, де вона. Подивись: ratingo logs',
  folderMissing: (folder) => `Не бачу теки ${folder}`,

  fileMissing: (file) => `Не бачу файлу ${file}`,
  restoreQuestion: (file) =>
    `Дані в Ratingo буде замінено тими, що у файлі ${file}. Поточні спершу збережуться, тож це можна скасувати. Продовжити? [y/N] `,
  restoring: 'Відновлюю. Ratingo перезапуститься.',
  restoreDone: 'Готово. Дані з файлу повернуто.',
  restoreUndo: (previousFile) =>
    `Передумав? Дані, які були до цього, лежать у цій теці. Повернути їх: ratingo restore ${previousFile}`,
  previousDataStayedInside: (previousFile) =>
    `Дані, які були до цього, не вдалося покласти в цю теку. Вони лишились усередині Ratingo: /data/backups/${previousFile}`,
  restoreFailed: 'Не вийшло відновити. Дані лишились як були. Подивись причину: ratingo logs',
  restoreStillPending:
    'Відновлення не завершилось, але воно заплановане: дані заміняться при наступному запуску Ratingo.',
  restoredButNotUp:
    'Дані з файлу повернуто, але Ratingo після цього не запустився. Подивись причину: ratingo logs',
  restoreUnclear:
    'Ratingo ще не сказав, чи відновлення пройшло. Перевір за хвилину: ratingo status, а причину шукай тут: ratingo logs',

  uninstallQuestion:
    'Прибрати Ratingo з цього компʼютера? Дані лишаться, і їх можна буде підняти знову. Продовжити? [y/N] ',
  uninstallWithDataQuestion:
    'Цей Ratingo тримає дані всередині контейнера, тож разом із ним зникнуть і вони. Спершу збережи копію: ratingo backup. Прибрати все? [y/N] ',
  uninstalledWithData: 'Ratingo прибрано разом із даними, які він тримав у контейнері.',
  uninstalled: (dataLocation) => `Ratingo прибрано. Дані лишились тут: ${dataLocation}`,
  deleteVolumeHint: (volume) => `Видалити й дані назавжди: docker volume rm ${volume}`,
  removeCommandHint: (commandPath) => `Прибрати саму команду: видали файл ${commandPath}`,

  needsYes: 'Тут потрібне підтвердження. Щоб не питати, додай --yes',
  cancelled: 'Нічого не змінено.',
  interrupted: 'Перервано.',
  finishingStep: 'Перериваю. Закінчую поточний крок, щоб нічого не зламати.',
  unexpected: (detail) => `Сталося щось несподіване: ${detail}. Напиши про це: ${HELP_URL}`,
  yesAnswers: ['y', 'yes', 'т', 'так'],
};
