const VERSION = /^v?(\d+)\.(\d+)\.(\d+)$/;

type Parts = readonly [major: number, minor: number, patch: number];

const partsOf = (version: string): Parts | null => {
  const found = VERSION.exec(version.trim());
  return found ? [Number(found[1]), Number(found[2]), Number(found[3])] : null;
};

export const isNewerVersion = (candidate: string, current: string): boolean => {
  const offered = partsOf(candidate);
  const installed = partsOf(current);
  if (offered === null || installed === null) return false;
  const differing = offered.findIndex((part, index) => part !== installed[index]);
  return differing >= 0 && offered[differing] > installed[differing];
};
