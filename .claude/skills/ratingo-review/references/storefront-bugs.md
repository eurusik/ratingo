# Storefront bugs that already happened

Happy's checks cover mostly server code. These come from past `fix(storefront)` commits; run `git show <commit>` for the details.

## Back, forward and history

- A page opened from a push or a direct link has nothing behind it: "back" goes to its parent and never loops (`8766f21`)
- The iOS edge swipe shows the snapshot of the previous history entry. A wizard step writes its entry before the new step paints (`333120e`)
- A page stays mounted after you leave it, so a second visit starts with old state and an unmarked history entry (`d83851e`)
- Leaving through a menu must not replace the entry the user expects to return to (`87bd4ca`)

## Skeletons and reveal

- A skeleton has the height and the number of rows of the real content (`27a26ce`)
- Only content fades in. A placeholder that fades, or replaces an identical one, blinks (`82fb574`)
- Content that hydrates later inside `Suspense` must not flash from transparent (`6a9795d`)
- A tab that was not warmed shows its skeleton at once, not a black page (`b0305c2`)
- A wrapper added for an animation can break the `gap` of the column around it (`7a29271`)

## Lists, texts and counters

- Empty list, filter without matches, search without matches, loading and failed are five different states. Claim nothing until the answer to the current query is here (`5180fd5`, `ad21930`)
- A count or badge follows the server, and an optimistic value is never read as news (`34a20ec`, `897b4dd`)
- One failed request must not remove what does not depend on it (`36a925d`)

## Touch, focus and keyboard

- A gesture that starts on a link or button inside the row still works: `lostpointercapture` bubbles (`c86a06d`)
- An open swiped row closes after its action (`b0f5a31`)
- The field and the text being answered stay visible above the keyboard (`fa73cd3`)
- A finished request must not take focus from someone who is typing (`281c941`)
- Everything that opens on hover also opens and closes by touch (`281c941`)

## Push and the installed app

- A tapped push opens its page also when the app sleeps, is offline or the check fails (`fa192b7`, `fa6188e`)
- A banner is removed only when its notification was seen (`045e082`)
