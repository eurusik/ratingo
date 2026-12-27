# Checking the PWA in the iOS Simulator

Needs macOS with Xcode. Use a production build: dev mode has no service worker and compiles pages on the first tap.

```bash
npm run build --workspace=storefront && npm run start --workspace=storefront   # port 3003, with the API running
xcrun simctl list devices available
xcrun simctl bootstatus "iPhone 17" -b && open -a Simulator   # boots it if needed and waits until it is ready
xcrun simctl openurl booted http://localhost:3003/
```

Right after a cold boot Safari can stay white for several seconds. Wait before you record.

## Safari and the installed app

Check both. To install on iOS 26: the ⋯ button in Safari, Share, More, "Add to Home Screen", then open the icon. `simctl` cannot tap. Use the iOS Simulator tool of the Claude app when the session has it (it taps by coordinates from a screenshot), or ask the person.

Make the swipe from the left edge quick, about 0.2 s. A slow synthetic swipe can fall back in the installed app, and that is not a bug of the page.

Remove the icon and the site data before you test another build on the same address. An old service worker serves old chunks and causes hydration errors that are not in your change.

## Record and read frames

```bash
xcrun simctl io booted recordVideo --codec=h264 --force /tmp/flow.mov     # stop with Ctrl+C (SIGINT)
ffmpeg -y -i /tmp/flow.mov -vf "mpdecimate,scale=120:-1,tile=16x16" -fps_mode vfr -frames:v 1 -update 1 /tmp/flow.png
ffmpeg -y -i /tmp/flow.mov -vf "signalstats,metadata=print:key=lavfi.signalstats.YAVG:file=/tmp/brightness.txt" -f null -
```

The strip keeps only frames where something changed, 256 at most, so record one path at a time. Look at it for blank frames and jumps. A sudden dip or peak in brightness during a slide is a blink.

## What to go through

- Tap in, the back button, and the swipe from the left edge. The previous screen must already be under the finger, and a second visit must behave like the first
- First tap on each dock tab right after launch, then again; scroll positions come back
- Sheets: open, drag down, open the keyboard, swipe back while open
- The notch and the home indicator: nothing sits under them, and the header does not change height
- Cold start from the icon: launch screen, then the page, without a flash

## Known limits

- Web push cannot be subscribed in the simulator. It needs a real iPhone on dev over https
- A grey crossfade of a few frames before the launch screen at cold start is iOS itself. A second one was seen on the launch screen about 8 seconds in; its cause is not known

Shut down only the simulator you booted: `xcrun simctl shutdown "iPhone 17"`.
