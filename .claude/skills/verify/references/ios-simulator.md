# Checking the PWA in the iOS Simulator

Needs macOS with Xcode. Use a production build: dev mode has no service worker and compiles pages on the first tap.

```bash
npm run build --workspace=storefront && npm run start --workspace=storefront   # port 3003, with the API running
xcrun simctl list devices available
xcrun simctl boot "iPhone 17" && open -a Simulator
xcrun simctl openurl booted http://localhost:3003/
```

## Safari and the installed app

Check both. To install: Share, then "Add to Home Screen", then open the icon. The simulator cannot do this from the command line, so click it through or ask the person.

Remove the icon and the site data before you test another build on the same address. An old service worker serves old chunks and causes hydration errors that are not in your change.

## Record and read frames

```bash
xcrun simctl io booted recordVideo --codec=h264 --force /tmp/flow.mov     # stop with Ctrl+C (SIGINT)
ffmpeg -i /tmp/flow.mov -vf "fps=30,scale=200:-1,tile=10x4" -frames:v 1 /tmp/flow.png
ffmpeg -i /tmp/flow.mov -vf "signalstats,metadata=print:key=lavfi.signalstats.YAVG:file=/tmp/brightness.txt" -f null -
```

Look at the strip for blank frames and jumps. A sudden dip or peak in brightness during a slide is a blink.

## What to go through

- Tap in, the back button, and the swipe from the left edge. The previous screen must already be under the finger, and a second visit must behave like the first
- First tap on each dock tab right after launch, then again; scroll positions come back
- Sheets: open, drag down, open the keyboard, swipe back while open
- The notch and the home indicator: nothing sits under them, and the header does not change height
- Cold start from the icon: launch screen, then the page, without a flash

## Known limits

- Web push cannot be subscribed in the simulator. It needs a real iPhone on dev over https
- A one or two frame grey crossfade at cold start is iOS itself

Shut down only the simulator you booted: `xcrun simctl shutdown "iPhone 17"`.
