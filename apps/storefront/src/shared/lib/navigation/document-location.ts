export function replaceDocumentLocation(path: string): void {
  window.location.replace(path);
}

export function openDocumentLocation(url: string): void {
  window.location.assign(url);
}
