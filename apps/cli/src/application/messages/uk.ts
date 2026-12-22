import { DOCKER_INSTALL_URL, HELP_URL, INSTALL_COMMAND, type Messages } from './messages';

const HELP = `Як користуватись:
  ratingo start             запустити (або встановити, якщо ще немає)
  ratingo stop              зупинити, дані залишаються
  ratingo update            оновити до нової версії
  ratingo backup [тека]     зберегти копію даних у цю теку
  ratingo restore <файл>    повернути дані з копії
  ratingo status            чи працює і де відкрити
  ratingo logs              що відбувається всередині
  ratingo version           яка версія встановлена
  ratingo uninstall         прибрати Ratingo, дані залишаються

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
  unknownCommand: (word) => `Не знаємо команди «${word}». Усі команди: ratingo help`,
  unknownOption: (word) => `Не знаємо прапорця «${word}». Усі прапорці: ratingo help`,
  extraWord: (word) => `Зайве слово «${word}». Як правильно: ratingo help`,
  restoreNeedsFile: 'Вкажіть, з якого файлу: ratingo restore <файл>',

  dockerMissing: `Потрібен Docker. Встановіть його: ${DOCKER_INSTALL_URL}`,
  dockerNotRunning: 'Docker встановлений, але не запущений. Запустіть його і спробуйте ще раз.',
  dockerNoPermission:
    'Docker не дає цій програмі доступу. Додайте себе в групу docker або запустіть команду через sudo.',
  notInstalled: 'Ratingo ще не встановлений. Запустіть: ratingo start',
  isStopped: 'Ratingo зупинений. Запустіть: ratingo start',

  notReadyYet:
    'Ratingo ще запускається або чекає на налаштування. Спробуйте, коли ratingo status покаже, що він працює.',
  updateWasInterrupted:
    'Минуле оновлення обірвалось посередині. Запустіть ratingo start, і ми повернемо все на місце.',

  downloading: 'Завантажуємо Ratingo, перший раз це кілька хвилин',
  starting: 'Запускаємо Ratingo.',
  waiting: 'Чекаємо, поки Ratingo запуститься',
  needsSetup: (url, code) => `Залишився один крок. Відкрийте ${url} і введіть код: ${code}`,
  needsSetupWithoutCode: (url) =>
    `Залишився один крок. Відкрийте ${url} і пройдіть налаштування. Код шукайте тут: ratingo logs`,
  runningAt: (url) => `Ratingo працює: ${url}`,
  badgeRunning: 'працює',
  badgeNeedsSetup: 'залишився один крок',
  standingStarting: 'запускається',
  standingStopped: 'зупинений',
  standingMissing: 'ще не встановлений',
  labelAddress: 'Адреса',
  labelVersion: 'Версія',
  labelOpen: 'Відкрийте',
  labelCode: 'Уведіть код',
  codeIsInLogs: 'шукайте тут: ratingo logs',
  stillStarting: 'Ratingo досі запускається. Подивіться, що відбувається: ratingo logs',
  notOnPath: (commandPath, folder) =>
    `Команда лежить тут: ${commandPath}. Щоб писати просто «ratingo», додайте ${folder} у PATH.`,
  stopping: 'Зупиняємо Ratingo',
  stopped: 'Ratingo зупинено. Дані залишились на місці.',

  versionIs: (version) => `Ratingo ${version}`,
  versionUnknown: 'Ratingo встановлений, але версію не вказано в образі.',
  commandVersionIs: (version) => `Ratingo CLI ${version}`,
  updatingCommand: 'Оновлюємо Ratingo CLI',
  commandUpdated: (version) => `Ratingo CLI теж оновлено: ${version}.`,
  commandUpdateIsManual: (version) =>
    `Вийшов новіший Ratingo CLI (${version}). Щоб оновити його, виконайте ще раз: ${INSTALL_COMMAND}`,

  checkingForUpdate: 'Перевіряємо, чи є нова версія',
  downloadingUpdate: 'Завантажуємо нову версію',
  offline: 'Не вдалося перевірити нову версію (немає інтернету?). Залишаємо ту, що є.',
  cannotDownload: 'Не вдалося завантажити Ratingo. Перевірте інтернет і спробуйте ще раз.',
  upToDate: 'У вас уже найновіша версія.',
  updating: 'Є нова версія. Оновлюємо, дані залишаються на місці.',
  updated: 'Оновлено.',
  updateRolledBack:
    'Нову версію не вдалося запустити, тому ми повернули попередню. Ratingo працює як раніше.',
  updateNotReady:
    'Нова версія встановлена, але ще не запустилась. Дані на місці. Подивіться причину: ratingo logs',
  updateNeedsDataFolder:
    'У цього контейнера дані лежать усередині нього, тож оновлення їх зітре. Спершу збережіть копію: ratingo backup',
  interruptedUpdateRepaired:
    'Минуле оновлення обірвалось посередині. Ми повернули попередню версію на місце.',

  portBusy: (port) =>
    `Порт ${port} уже зайнятий іншою програмою. Виберіть інший: RATINGO_PORT=9000 ratingo start`,
  portBusyForExisting: (port) =>
    `Порт ${port} зайнятий іншою програмою. Зупиніть її і запустіть ще раз: ratingo start`,
  diskFull: 'На диску закінчилось місце. Звільніть трохи і спробуйте ще раз.',
  dockerSaid: (lastLine) => `Docker не зміг це зробити: ${lastLine}`,

  savingBackup: 'Зберігаємо копію даних',
  backupSaved: (path) => `Копію збережено: ${path}`,
  backupNeedsUpdate:
    'Ця версія ще не вміє робити й повертати копії. Спершу оновіть: ratingo update',
  backupPathUnknown: 'Ratingo зробив копію, але не сказав, де вона. Подивіться: ratingo logs',
  folderMissing: (folder) => `Не знайшли теку ${folder}`,

  fileMissing: (file) => `Не знайшли файл ${file}`,
  restoreQuestion: (file) =>
    `Дані в Ratingo буде замінено тими, що у файлі ${file}. Поточні спершу збережуться, тож це можна скасувати. Продовжити? [y/N] `,
  restoring: 'Відновлюємо. Ratingo перезапуститься.',
  restoreDone: 'Готово. Дані з файлу повернуто.',
  restoreUndo: (previousFile) =>
    `Передумали? Дані, які були до цього, лежать у цій теці. Повернути їх: ratingo restore ${previousFile}`,
  previousDataStayedInside: (previousFile) =>
    `Дані, які були до цього, не вдалося покласти в цю теку. Вони залишились усередині Ratingo: /data/backups/${previousFile}`,
  restoreFailed: 'Не вийшло відновити. Дані залишились як були. Подивіться причину: ratingo logs',
  restoreStillPending:
    'Відновлення не завершилось, але воно заплановане: дані заміняться під час наступного запуску Ratingo.',
  restoredButNotUp:
    'Дані з файлу повернуто, але Ratingo після цього не запустився. Подивіться причину: ratingo logs',
  restoreUnclear:
    'Ratingo ще не сказав, чи відновлення пройшло. Перевірте за хвилину: ratingo status, а причину шукайте тут: ratingo logs',

  uninstallQuestion:
    'Прибрати Ratingo з цього компʼютера? Дані залишаться, і їх можна буде підняти знову. Продовжити? [y/N] ',
  uninstallWithDataQuestion:
    'Цей Ratingo тримає дані всередині контейнера, тож разом із ним зникнуть і вони. Спершу збережіть копію: ratingo backup. Прибрати все? [y/N] ',
  uninstalledWithData: 'Ratingo прибрано разом із даними, які він тримав у контейнері.',
  uninstalled: (dataLocation) => `Ratingo прибрано. Дані залишились тут: ${dataLocation}`,
  deleteVolumeHint: (volume) => `Видалити й дані назавжди: docker volume rm ${volume}`,
  removeCommandHint: (commandPath) => `Прибрати саму команду: видаліть файл ${commandPath}`,

  needsYes: 'Тут потрібне підтвердження. Щоб не питати, додайте --yes',
  cancelled: 'Нічого не змінено.',
  interrupted: 'Перервано.',
  finishingStep: 'Перериваємо. Закінчуємо поточний крок, щоб нічого не зламати.',
  unexpected: (detail) => `Сталося щось несподіване: ${detail}. Напишіть про це: ${HELP_URL}`,
  yesAnswers: ['y', 'yes', 'т', 'так'],
};
