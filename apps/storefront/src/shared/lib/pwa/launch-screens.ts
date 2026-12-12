import LAUNCH_SCREEN_CONFIG from './launch-screens.json';

export const LAUNCH_SCREEN_DIRECTORY = '/launch';

export const LAUNCH_MARK_SIZE = LAUNCH_SCREEN_CONFIG.markSize;

export const LAUNCH_TARGET_SELECTOR = '[data-launch-target]';

export const LAUNCH_TARGET_PROPS = { 'data-launch-target': '' } as const;

export interface LaunchScreen {
  width: number;
  height: number;
  pixelRatio: number;
}

export function launchScreenFileName({ width, height, pixelRatio }: LaunchScreen): string {
  return `${width * pixelRatio}x${height * pixelRatio}.png`;
}

export function launchScreenMedia({ width, height, pixelRatio }: LaunchScreen): string {
  return `(device-width: ${width}px) and (device-height: ${height}px) and (-webkit-device-pixel-ratio: ${pixelRatio}) and (orientation: portrait)`;
}

export const LAUNCH_SCREENS: readonly LaunchScreen[] = LAUNCH_SCREEN_CONFIG.devices;

export const LAUNCH_SCREEN_IMAGES = LAUNCH_SCREENS.map((screen) => ({
  url: `${LAUNCH_SCREEN_DIRECTORY}/${launchScreenFileName(screen)}`,
  media: launchScreenMedia(screen),
}));
