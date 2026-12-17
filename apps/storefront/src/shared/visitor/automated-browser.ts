import { classifyVisitor, isAutomatedVisitor } from './visitor-kind';

export const isAutomatedBrowser = (): boolean =>
  typeof window !== 'undefined' && isAutomatedVisitor(classifyVisitor(window.navigator.userAgent));
