import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';

const SHELL = join(__dirname, '(shell)');
const DOCK_TABS = ['(home)', '(browse)/browse', '(browse)/browse/[category]', 'calendar', 'my'];

const pages = readdirSync(SHELL, { recursive: true, encoding: 'utf8' })
  .filter((file) => file.endsWith('page.tsx'))
  .map((file) => dirname(file));

function prefetchesShell(file: string): boolean {
  return (
    existsSync(file) && /^export const prefetch = 'partial';$/m.test(readFileSync(file, 'utf8'))
  );
}

function hasPrefetchedShell(route: string): boolean {
  if (prefetchesShell(join(SHELL, route, 'page.tsx'))) return true;
  for (let folder = join(SHELL, route); relative(SHELL, folder) !== ''; folder = dirname(folder)) {
    if (prefetchesShell(join(folder, 'layout.tsx'))) return true;
  }
  return false;
}

function waitsForSlide(route: string): boolean {
  return readFileSync(join(SHELL, route, 'page.tsx'), 'utf8').includes(
    '<AfterNavigationTransition>',
  );
}

describe('prefetched shells', () => {
  it.each(pages.filter((route) => !DOCK_TABS.includes(route)))(
    'slides in %s without waiting for the server',
    (route) => expect(hasPrefetchedShell(route)).toBe(true),
  );

  it.each(pages.filter((route) => !DOCK_TABS.includes(route)))(
    'keeps the skeleton of %s until the slide ends',
    (route) => expect(waitsForSlide(route)).toBe(true),
  );

  it.each(DOCK_TABS)('leaves the dock tab %s with its full prefetch', (route) => {
    expect(pages).toContain(route);
    expect(hasPrefetchedShell(route)).toBe(false);
  });
});
