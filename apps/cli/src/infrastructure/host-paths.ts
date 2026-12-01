const BACKUP_EXTENSION = '.dump';
const ANY_SEPARATOR = /[\\/]/;
const TRAILING_SEPARATORS = /[\\/]+$/;
const WINDOWS_SEPARATOR = '\\';
const WINDOWS_PATH_DELIMITER = ';';
const POSIX_PATH_DELIMITER = ':';

export const fileNameOf = (path: string): string =>
  path.split(ANY_SEPARATOR).filter(Boolean).pop() ?? path;

export const folderOf = (path: string): string =>
  path.slice(0, path.length - fileNameOf(path).length).replace(TRAILING_SEPARATORS, '');

export const backupNameFor = (hostFile: string): string => {
  const name = fileNameOf(hostFile);
  return name.endsWith(BACKUP_EXTENSION) ? name : `${name}${BACKUP_EXTENSION}`;
};

export const isFolderOnPath = (pathVariable: string | undefined, folder: string): boolean => {
  const delimiter = folder.includes(WINDOWS_SEPARATOR)
    ? WINDOWS_PATH_DELIMITER
    : POSIX_PATH_DELIMITER;
  return (pathVariable ?? '')
    .split(delimiter)
    .some((entry) => entry.replace(TRAILING_SEPARATORS, '') === folder);
};
