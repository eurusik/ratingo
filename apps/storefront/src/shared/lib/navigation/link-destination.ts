export function staysOnPage(href: string): boolean {
  return new URL(href, window.location.href).pathname === window.location.pathname;
}
