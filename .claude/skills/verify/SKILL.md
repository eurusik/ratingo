---
name: verify
description: Prove that a Ratingo change works - run the right checks, start the site locally with a seeded database, click through the screens, and check PWA transitions frame by frame, on the iOS Simulator when there is one. Use after any code change, for bug fixes, and for every new or changed screen.
---

# Verify a change

A green test suite is not proof. Reproduce the original problem, see it gone, then try the edges.

## 1. Checks for what changed

Run a single spec while working and the area's full set once at the end, independent ones in parallel.

| Area | Commands |
| --- | --- |
| API | `npm run lint`, `typecheck`, `test`, `lint:dead-code`, each with `--workspace=api`; `test:e2e` for HTTP behavior |
| Database | `npm run lint:migrations --workspace=api`; with the local stack up, `REVIEWS_DATABASE_URL=postgres://ratingo@127.0.0.1:5439/ratingo_v2 npm run test:db --workspace=api` |
| Storefront | `npm run lint`, `typecheck`, `test`, `lint:dead-code`, each with `--workspace=storefront` |
| AI agents | `npm run build:packages` once, then `npm run lint`, `typecheck` and `test`, each with `--workspace=@ratingo/ai-<name>` |
| DTO or controller | `npm run contracts:update`; commit the generated files |
| Job, queue or provider | `npm run system-card:update`; commit the generated file |

## 2. The running site

In a Linux or cloud session (Postgres, Redis and Chromium are installed there):

```bash
npm ci                                   # only when node_modules is missing
cd .claude/skills/verify/scripts
./local-stack.sh up                      # database, seed, API 3001, storefront 3003
./local-stack.sh up production           # the same with a production build: use it for transitions and PWA
node browser.cjs /shows/test-show /my    # phone and desktop screenshots, signed in
node browser.cjs --guest /movies/test-movie
./local-stack.sh sql -c "select slug from media_items"
./local-stack.sh down                    # always, at the end
```

On a Mac start the stack as in `CONTRIBUTING.md`; `browser.cjs` and `flow.cjs` work there too once the API is on 3001 and the storefront on 3003. If Playwright has no browser yet, run `npx playwright install chromium` once.

- Seeded pages: `/movies/test-movie`, `/movies/upcoming-movie`, `/shows/test-show`. Add rows with `sql` for the state your change needs
- Open the screenshots and look at them. "No problems" only means no console errors, failed API calls or sideways scroll
- For a click path, write a throwaway script outside the repository with `openPage` from `browser.cjs`

## 3. Movement: every new or changed screen

Start the stack with `up production` (dev mode compiles on the first tap). Follow the path a person takes: into the screen, through its actions, and back.

```bash
node flow.cjs / 'a[href="/shows/test-show"]' 'a[aria-label="Назад"]' 'nav a[href^="/calendar"]'
node flow.cjs --slow / 'a[href="/shows/test-show"]'    # slow phone and network: shows the skeleton
node flow.cjs --desktop / 'a[href="/shows/test-show"]'
```

It taps each selector as an installed phone app and saves one filmstrip per step. Read the strip:
- on a phone entering slides in from the right (`nav-forward`) and back from the left (`nav-back`); on desktop the new page rises in. Tabs and filters change in place
- the skeleton has the shape of the content, and nothing jumps when content arrives
- no black, white or empty frame, no moment where the tap seems ignored
- going back restores the scroll position

Frame times from this machine are only good for comparing before and after.

## 4. iOS Simulator

Chromium does not show Safari's problems (edge swipe, black frames, keyboard, safe areas, launch screen). For a new screen, a transition, a sheet, a gesture or a PWA change, follow [references/ios-simulator.md](references/ios-simulator.md). It needs a Mac. If the session has none and cannot run commands on the owner's Mac, say plainly that the simulator was not checked.

## 5. Edges to try

Guest and signed in; empty list and long Ukrainian text; missing poster, date or rating; failed and slow API; double tap and going back halfway; phone and desktop; reduced motion.

## 6. Report

What was reproduced and is gone, which commands passed, which screens were looked at, and what was not checked.
