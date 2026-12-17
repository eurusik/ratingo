import { hasCrawlerMarker } from './visitor-kind';

export const isAutomatedBrowser = (): boolean =>
  typeof window !== 'undefined' && hasCrawlerMarker(window.navigator.userAgent);
