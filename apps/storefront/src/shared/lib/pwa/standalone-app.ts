const STANDALONE_DISPLAY_QUERY = '(display-mode: standalone)';

interface IosNavigator extends Navigator {
  standalone?: boolean;
}

export function isStandaloneApp(): boolean {
  const isHomeScreenApp = (navigator as IosNavigator).standalone === true;
  return isHomeScreenApp || window.matchMedia(STANDALONE_DISPLAY_QUERY).matches;
}
