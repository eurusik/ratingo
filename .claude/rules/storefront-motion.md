---
paths:
  - "apps/storefront/app/**"
  - "apps/storefront/src/**"
  - "packages/ui/src/**"
---

# Storefront Motion and PWA

The storefront is installed as a PWA and must feel like a native app: every tap answers at once, and no screen appears, blinks or jumps without a transition.

## Changing the screen
- Pick the movement by meaning: `ForwardLink` pushes a deeper screen, `BackLink` returns, `InPlaceLink` changes the current screen (tabs, filters, switches). In handlers use `navigateForward`, `navigateBack`, `navigateToTab` from `@/shared/lib`. Bare `router.push` or `router.replace` is only for changing the current screen in place, as Browse does with its filters
- A link inside a sheet closes the sheet in `onClick`; a menu closes itself. `navigateForward` waits until the sheet or menu has left the screen: iOS keeps a picture of the page at the moment of the push and shows it under the finger on swipe back
- An action chosen in a row menu runs after the sheet or menu has left the screen (`RowSheet` and `RowMenuDropdown` wait with `whenClosingOverlaysAreGone`): it often removes the row, and the menu inside the row would vanish without closing
- Opening a row must not change the list it was tapped in, even if the row no longer fits the filter: Safari paints that change before the push, and swipe back shows it. Keep the row until a new visit (`useForgetOnNewVisit`), as notifications do. A small change in the row itself (a dot that goes away) is fine if it takes no space, keeps the same row mounted and is painted before the push: return its promise from `onClick` of `ForwardLink`
- The browser's own back and forward slide too: `BrowserTraversalTransition` plays our movement when the browser has not animated the step (`hasUAVisualTransition` is false: desktop back, Android buttons) and the screen above was opened with `navigateForward`. After an iPhone swipe nothing of ours plays
- Steps inside one route (wizard, review queue) use `changeStep` with `StepTransition`
- A route under `app/(shell)/` gets push and pop from `template.tsx`; don't wrap it in `PageTransition` again
- A poster or photo that exists on both screens is marked with `SHARED_ART_SOURCE` / `SHARED_ART_TARGET` and travels between them
- A route opened by a push exports `prefetch = 'partial'` from its layout or page (`app/prefetched-shells.test.ts` checks it). Layouts and `loading.tsx` read the locale cookie, so without it the prefetched shell is empty, every push waits for the server and the old screen freezes. Dock tabs don't export it: they have a full prefetch. Don't put `prefetch={false}` on a `ForwardLink`: the shell is one small request for all links to a route and doesn't read its params
- A push waits up to 2.5 s for its screen and then slides it in. If the screen is later than that, the transition is skipped rather than sliding the old page over itself
- Dock tabs, the desktop header and browser back between sections fade the new screen in (`navigateToTab`, `fadeInOnNextRouteCommit`). They don't use a view transition: it would freeze the moving capsule in the dock

## Arriving content
- Every route has a `loading.tsx` whose skeleton repeats the real layout: same bars, gaps and sizes, so nothing moves when content replaces it. Dock tab skeletons show without a delay; hiding them gave a black screen
- Content that replaces a placeholder or other content (a tab, chip or filter switch) fades in through `Reveal` / `useContentReveal`, never with a hard cut. The fade starts at 0.4: the skeleton is already gone, so a fade from zero shows an empty frame, up to 100 ms on an iPhone. Content that appears where nothing was fades from zero through `AppearingReveal`
- Content that arrives while the screen is still sliding waits for the slide to end, otherwise it replaces the skeleton with a hard cut: every pushed `page.tsx` is wrapped in `AfterNavigationTransition` (`app/prefetched-shells.test.ts` checks it), so is a late `Suspense` block inside it, and a client page passes the pending flag of a client query through `usePendingWhileMoving`
- A poster or photo that has travelled from the previous screen stays outside `Reveal`: fading the whole page hides it for a moment. Fade the blocks around it. `ArrivingArt` hands one and the same `<img>` from the skeleton to the page: a new element with the same address can stay grey for a frame in Safari
- A fade starts after the content has been painted once (`fadeInOncePainted`): the first frame of a heavy page can take as long as the fade, and then it looks like a cut
- A block that may turn out empty asks for its data already in the skeleton, and its placeholder folds away through `GrowingSlot` instead of vanishing
- Code and data behind a tap (sheet, thread, tab) load on idle or on touch, before the tap needs them
- Work that moves or grows the page (opening a thread, scrolling to a comment) starts after `onNavigationTransitionEnd`

## Kept-alive screens
- `cacheComponents` keeps recent screens mounted and hidden, so mount is not "a new visit": close sheets with `useCloseOnHide`, and don't tie history entries or one-time setup to the first mount
- Layout effects run again each time a kept screen is shown, and CSS animations start over. An entrance animation plays once per visit (`useContentReveal` remembers it), otherwise the screen blinks right after a swipe back. Hidden screens are still in the document: `document.querySelectorAll` finds their elements too
- `partialPrefetching` stays `false`: with it the dock tabs lost their prefetch and showed a black screen

## Animation
- Move screens and large blocks only with `transform` and `opacity`; take page durations and easing from `packages/ui/src/styles/view-transitions.css`
- Don't change the opacity of the page behind a push or pop: it reads as a blink
- Safari can freeze a CSS `opacity` animation that starts inside the arriving screen during a push: it stays dim until it ends, then jumps. Content that arrives then shows without a fade (`Reveal`) or fades frame by frame (`fadeInFrameByFrame` in `shared/ui/mascot`)
- Don't put `mask-image` over a layer that moves on its own (`will-change`, a running CSS animation): Safari leaves it out of the picture it keeps for the swipe, so it vanishes under the finger and then switches on. Fade it with a gradient to `--background` on top
- Respect `prefers-reduced-motion` in CSS and in `element.animate`

## App shell
- A touch on a list that is still moving only stops it: `TouchStopsScrollGuard` cancels the press and the click when the finger leaves, so a swipe that starts there still works. Without it React Aria clicks the button itself 80 ms after the touch, because the browser gives no click. Bars that are `fixed` or `sticky` keep working while the page moves
- Bars and docks use the `safe-top` / `safe-bottom` tokens; the phone header keeps one height on every page
- Dialogs are `ResponsiveDialog` or `Sheet`: they already handle system back, the keyboard and the bottom inset
- A dialog with steps or typed text also passes `backSteps`, the number of steps back that lead out of it. Safari has no `CloseWatcher`, so without held history entries an edge swipe leaves the whole page and drops the text
- Never add history entries in answer to an edge swipe: a swipe is not a touch for WebKit, and an entry added without a recent touch is skipped by the next swipe together with the one before it. `back-entries.ts` goes forward to the entry it already has instead
- After an edge swipe iOS has already shown the closing under the finger, so ours must not play again: surfaces drop it with `useUnseenClosing`, steps ask `isBackShownByBrowser()`. The swipe itself works only while nobody calls `preventDefault` on its `touchmove`; `leaveEdgeSwipesToSystem` takes care of that in every open surface
- The service worker, launch screen and standalone mode exist only in a production build or an installed app, so check them there (skill `verify`)
