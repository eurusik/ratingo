const fs = require('node:fs');
const path = require('node:path');

const { SITE, STACK_DIR, launchBrowser, openPage } = require('./browser.cjs');

const OUTPUT_DIR = path.join(STACK_DIR, 'flows');
const LOAD_SETTLE_MS = 2500;
const DIALOG_CLOSE_MS = 700;
const TAP_OPTIONS = { timeout: 5000 };
const STEP_RECORD_MS = 1800;
const SLOW_CPU_RATE = 4;
const SLOW_LATENCY_MS = 400;
const SLOW_BYTES_PER_SECOND = 500_000;
const FROZEN_SCREEN_MS = 200;
const SHEET_FRAMES = 14;
const FRAME_WIDTH = { phone: 220, desktop: 530 };
const DARK_FLASH_RATIO = 0.6;
const LIGHT_FLASH_MARGIN = 35;

const pretendInstalledApp = () => {
  Object.defineProperty(navigator, 'standalone', { value: true });
};

const recordMotion = () => {
  const motion = { transitions: [], longestFrameMs: 0, lastFrameAt: 0 };
  window.recordedMotion = motion;
  const original = document.startViewTransition?.bind(document);
  if (original) {
    document.startViewTransition = (options) => {
      motion.transitions.push(options?.types ?? ['untyped']);
      return original(options);
    };
  }
  const sample = (now) => {
    if (motion.lastFrameAt > 0) {
      motion.longestFrameMs = Math.max(motion.longestFrameMs, now - motion.lastFrameAt);
    }
    motion.lastFrameAt = now;
    requestAnimationFrame(sample);
  };
  requestAnimationFrame(sample);
};

const resetMotion = () =>
  Object.assign(window.recordedMotion, { transitions: [], longestFrameMs: 0 });

const slowDown = async (devtools) => {
  await devtools.send('Emulation.setCPUThrottlingRate', { rate: SLOW_CPU_RATE });
  await devtools.send('Network.enable');
  await devtools.send('Network.emulateNetworkConditions', {
    offline: false,
    latency: SLOW_LATENCY_MS,
    downloadThroughput: SLOW_BYTES_PER_SECOND,
    uploadThroughput: SLOW_BYTES_PER_SECOND,
  });
};

const captureFrames = async (devtools, run) => {
  const frames = [];
  const onFrame = ({ data, metadata, sessionId }) => {
    frames.push({ data, at: metadata.timestamp });
    devtools.send('Page.screencastFrameAck', { sessionId }).catch(() => {});
  };
  devtools.on('Page.screencastFrame', onFrame);
  await devtools.send('Page.startScreencast', { format: 'jpeg', quality: 60, maxWidth: 800 });
  await run();
  await devtools.send('Page.stopScreencast');
  devtools.off('Page.screencastFrame', onFrame);
  const startedAt = frames[0]?.at ?? 0;
  return frames.map(({ data, at }) => ({ data, ms: Math.round((at - startedAt) * 1000) }));
};

const closeFirstRunDialog = async (page) => {
  if (!(await page.locator('[role="dialog"]').filter({ visible: true }).count())) return;
  await page.keyboard.press('Escape');
  await page.waitForTimeout(DIALOG_CLOSE_MS);
};

const pickEvenly = (items, count) =>
  items.length <= count
    ? items
    : Array.from(
        { length: count },
        (_, index) => items[Math.round((index * (items.length - 1)) / (count - 1))],
      );

const measureBrightness = async (page, frames) =>
  page.evaluate(
    async (images) => {
      const canvas = new OffscreenCanvas(24, 48);
      const context = canvas.getContext('2d', { willReadFrequently: true });
      const levels = [];
      for (const data of images) {
        const image = new Image();
        image.src = `data:image/jpeg;base64,${data}`;
        await image.decode();
        context.drawImage(image, 0, 0, canvas.width, canvas.height);
        const { data: pixels } = context.getImageData(0, 0, canvas.width, canvas.height);
        let sum = 0;
        for (let index = 0; index < pixels.length; index += 4) {
          sum += (pixels[index] + pixels[index + 1] + pixels[index + 2]) / 3;
        }
        levels.push(sum / (pixels.length / 4));
      }
      return levels;
    },
    frames.map((frame) => frame.data),
  );

const findFlashes = (frames, brightness) => {
  const first = brightness[0];
  const last = brightness.at(-1);
  const isFlash = (level) =>
    level < Math.min(first, last) * DARK_FLASH_RATIO ||
    level > Math.max(first, last) + LIGHT_FLASH_MARGIN;
  const lastsTwoFrames = (index) => isFlash(brightness[index]) && isFlash(brightness[index + 1]);
  return frames.filter((_, index) => lastsTwoFrames(index)).map((frame) => frame.ms);
};

const saveFilmstrip = async (page, frames, frameWidth, file) => {
  const cells = pickEvenly(frames, SHEET_FRAMES)
    .map(
      ({ data, ms }) =>
        `<figure><img src="data:image/jpeg;base64,${data}" width="${frameWidth}"><figcaption>${ms} ms</figcaption></figure>`,
    )
    .join('');
  await page.setContent(
    `<style>body{margin:8px;display:flex;flex-wrap:wrap;gap:8px;background:#777;font:14px sans-serif}figure{margin:0}</style>${cells}`,
  );
  await page.screenshot({ path: file, fullPage: true });
};

const describeStep = ({ name, motion, frames, flashes, opens, landedOn }) => {
  const transitions = motion.transitions.map((types) => [...types].join('+')).join(', ');
  const warnings = [
    opens && opens !== landedOn && `the link to ${opens} did not open during the recording`,
    motion.longestFrameMs > FROZEN_SCREEN_MS &&
      `the screen froze longer than ${FROZEN_SCREEN_MS} ms`,
    flashes.length > 0 && `dark or light flash at ${flashes.join(', ')} ms`,
  ].filter(Boolean);
  return [
    `${name} -> ${landedOn}`,
    `transition: ${transitions || 'none'}`,
    `longest frame: ${Math.round(motion.longestFrameMs)} ms, frames: ${frames.length}`,
    ...warnings.map((warning) => `LOOK: ${warning}`),
  ].join('\n  ');
};

const runFlow = async ({ start, steps, screen, guest, slow }) => {
  fs.mkdirSync(OUTPUT_DIR, { recursive: true });
  const browser = await launchBrowser();
  try {
    const { page, problems } = await openPage(browser, { screen, guest });
    if (screen === 'phone') await page.addInitScript(pretendInstalledApp);
    await page.addInitScript(recordMotion);
    const devtools = await page.context().newCDPSession(page);
    await page.goto(`${SITE}${start}`, { waitUntil: 'load', timeout: 60_000 });
    await page.waitForTimeout(LOAD_SETTLE_MS);
    await closeFirstRunDialog(page);
    if (slow) await slowDown(devtools);
    const lab = await browser.newPage({ viewport: { width: 1640, height: 900 } });
    for (const [index, selector] of steps.entries()) {
      const target = page.locator(selector).filter({ visible: true }).first();
      await target.scrollIntoViewIfNeeded(TAP_OPTIONS);
      const opens = await target.evaluate((element) => element.closest('a[href]')?.pathname);
      await page.evaluate(resetMotion);
      const frames = await captureFrames(devtools, async () => {
        await (screen === 'phone' ? target.tap(TAP_OPTIONS) : target.click(TAP_OPTIONS));
        await page.waitForTimeout(slow ? STEP_RECORD_MS * 2 : STEP_RECORD_MS);
      });
      const motion = await page.evaluate(() => window.recordedMotion);
      const flashes = findFlashes(frames, await measureBrightness(lab, frames));
      const file = path.join(OUTPUT_DIR, `step-${index + 1}.png`);
      await saveFilmstrip(lab, frames, FRAME_WIDTH[screen], file);
      const landedOn = new URL(page.url()).pathname;
      console.log(describeStep({ name: selector, motion, frames, flashes, opens, landedOn }));
      console.log(`  ${file}`);
    }
    if (problems.length > 0) console.log(['problems:', ...problems].join('\n  '));
  } finally {
    await browser.close();
  }
};

const args = process.argv.slice(2);
const [start, ...steps] = args.filter((arg) => !arg.startsWith('--'));
if (!start || steps.length === 0) {
  console.error(
    "Usage: node flow.cjs [--guest] [--slow] [--desktop] /start 'css selector to tap' ...",
  );
  process.exit(1);
}
runFlow({
  start,
  steps,
  screen: args.includes('--desktop') ? 'desktop' : 'phone',
  guest: args.includes('--guest'),
  slow: args.includes('--slow'),
}).catch((error) => {
  console.error(error);
  process.exit(1);
});
