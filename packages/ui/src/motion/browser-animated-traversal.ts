export function browserMayHaveAnimated(event: PopStateEvent): boolean {
  return !('hasUAVisualTransition' in event) || event.hasUAVisualTransition !== false;
}
