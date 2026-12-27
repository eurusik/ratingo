---
name: ratingo-screen
description: Build or change a Storefront screen, sheet, tab or wizard step so it feels native in the PWA - slices, data, skeleton, transitions, texts and checks. Use for any new page or noticeable UI change in apps/storefront.
---

# A Storefront screen

Rules: `.claude/rules/storefront.md` and `storefront-motion.md`. Reference: the calendar (`app/(shell)/calendar`, `src/pages/calendar`) for a tab, a title page (`src/pages/media-details`) for a pushed screen, the import wizard (`src/pages/settings`) for steps.

Ready-made skills to open when the step needs them: `feature-sliced-design` for where code belongs, `heroui-react` for components, `vercel-composition-patterns` for a component with many modes, `vercel-react-view-transitions` when a transition misbehaves. Repository rules win (see `CLAUDE.md`).

## Decide first

1. How do people get here and leave? A deeper screen (push), a tab or filter (in place), a step, or a sheet over the current screen
2. What is visible at the first moment, before data arrives?
3. What do a guest, an empty list and an error see?

## Build

1. **Data.** Request function in `src/shared/api/<area>.ts` with types from `components['schemas']`. Query keys as a factory in the slice's `model/`, with a broad prefix to invalidate. If the endpoint is missing, start with the `ratingo-feature` skill
2. **Slices.** The page in `src/pages/<name>`, a user action in `src/features/<name>`, a business object in `src/entities/<name>`. Extract to a lower layer only when a second place needs it. Export through `index.ts`
3. **Route.** `app/(shell)/<route>/page.tsx` stays thin: params, metadata, prefetch, render the page slice
4. **Skeleton.** `loading.tsx` renders `<Name>PageSkeleton` from the page slice, built from the same layout parts as the page. Real titles and bars, placeholders only for data
5. **Movement.** Links in with `ForwardLink`, out with `BackLink` in `SubPageTopBar`, steps with `changeStep`. Mark shared posters. Fade content in with `Reveal`
6. **Interface.** Look for the piece in `src/shared/ui` and HeroUI before writing one. Icon buttons have a label, the tap target is at least 44 px, focus is visible
7. **Texts.** Both `uk.json` and `en.json`, Ukrainian first, with plural forms. No text in components
8. **Changes by the user.** Show the result at once, roll back or refetch on failure, invalidate the broad key. Example: `src/features/save-to-library`
9. **Search engines.** A public page needs metadata and canonical; a private route goes to `DISALLOWED_PATHS` in `src/shared/lib/seo/crawling.ts`

## Avoid

- `useEffect` that copies props or query data into state: derive it
- `'use client'` on a whole page when one button needs it
- A spinner in the middle of an empty screen
- Loading a sheet's code only on the first tap
- A finite `gcTime` on the server (see SSR memory)
- Copying from `apps/web-client`

## Done when

`ratingo-review` has no open findings and `verify` was run with its movement part: filmstrips into the screen and back on phone and desktop, plus the iOS Simulator when a Mac is available.
