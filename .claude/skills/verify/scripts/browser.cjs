const fs = require('node:fs');
const path = require('node:path');

const { chromium, devices } = require('playwright');

const SITE = 'http://localhost:3003';
const API = 'http://localhost:3001/api';
const STACK_DIR = process.env.RATINGO_STACK_DIR ?? '/tmp/ratingo-stack';
const OUTPUT_DIR = path.join(STACK_DIR, 'screenshots');
const SESSION_FILE = path.join(STACK_DIR, 'viewer-session.json');
const SESSION_LIFETIME_MS = 10 * 60 * 1000;
const DEV_ONLY_NOTICE = 'Next.js encountered runtime data';
const CLOUD_CHROMIUM = '/opt/pw-browsers/chromium';
const MESSAGE_LENGTH = 300;
const SETTLE_MS = 1500;
const VIEWER = { email: 'viewer@ratingo.test', username: 'viewer', password: 'Viewer-pass-1' };
const SCREENS = {
  phone: devices['iPhone 15'],
  desktop: { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 },
};

const launchBrowser = () =>
  chromium.launch(fs.existsSync(CLOUD_CHROMIUM) ? { executablePath: CLOUD_CHROMIUM } : {});

const postJson = async (route, body) => {
  const response = await fetch(`${API}${route}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  });
  return { ok: response.ok, body: await response.json() };
};

const requestSession = async () => {
  const registration = await postJson('/auth/register', VIEWER);
  if (registration.ok) return registration.body.data;
  const login = await postJson('/auth/login', VIEWER);
  if (login.ok) return login.body.data;
  throw new Error(`Cannot sign in: ${JSON.stringify(login.body)}`);
};

const savedSession = () => {
  if (!fs.existsSync(SESSION_FILE)) return null;
  const isFresh = Date.now() - fs.statSync(SESSION_FILE).mtimeMs < SESSION_LIFETIME_MS;
  return isFresh ? JSON.parse(fs.readFileSync(SESSION_FILE, 'utf8')) : null;
};

const createSession = async () => {
  const saved = savedSession();
  if (saved) return saved;
  const created = await requestSession();
  fs.writeFileSync(SESSION_FILE, JSON.stringify(created));
  return created;
};

let session;
const signIn = () => {
  session ??= createSession();
  return session;
};

const openPage = async (browser, { screen, guest = false }) => {
  const { defaultBrowserType, ...device } = SCREENS[screen];
  const context = await browser.newContext({
    ...device,
    locale: 'uk-UA',
    timezoneId: 'Europe/Kyiv',
  });
  if (!guest) {
    const tokens = await signIn();
    await context.addInitScript(({ accessToken, refreshToken }) => {
      if (localStorage.getItem('ratingo_refresh_token')) return;
      localStorage.setItem('ratingo_access_token', accessToken);
      localStorage.setItem('ratingo_refresh_token', refreshToken);
    }, tokens);
  }
  const page = await context.newPage();
  const problems = [];
  page.on('console', (message) => {
    if (message.type() !== 'error' || message.text().includes(DEV_ONLY_NOTICE)) return;
    problems.push(`console: ${message.text().slice(0, MESSAGE_LENGTH)}`);
  });
  page.on('pageerror', (error) => problems.push(`page: ${error.message.slice(0, MESSAGE_LENGTH)}`));
  page.on('response', (response) => {
    if (response.url().startsWith(API) && response.status() >= 400) {
      problems.push(`api: ${response.status()} ${response.url()}`);
    }
  });
  return { page, problems };
};

const shootRoute = async (browser, route, screen, options) => {
  const { page, problems } = await openPage(browser, { screen, ...options });
  await page.goto(`${SITE}${route}`, { waitUntil: 'load', timeout: 60_000 });
  await page.waitForTimeout(SETTLE_MS);
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  if (overflow > 0) problems.push(`layout: the page is ${overflow}px wider than the screen`);
  const viewer = options.guest ? 'guest' : 'viewer';
  const routeName = route.replace(/\W+/g, '-').replace(/^-|-$/g, '') || 'home';
  const file = path.join(OUTPUT_DIR, `${routeName}-${screen}-${viewer}.png`);
  await page.screenshot({ path: file });
  await page.context().close();
  console.log([file, ...(problems.length > 0 ? problems : ['no problems'])].join('\n  '));
};

const shoot = async (routes, options) => {
  fs.mkdirSync(OUTPUT_DIR, { recursive: true });
  const browser = await launchBrowser();
  try {
    for (const route of routes) {
      await Promise.all(
        Object.keys(SCREENS).map((screen) => shootRoute(browser, route, screen, options)),
      );
    }
  } finally {
    await browser.close();
  }
};

module.exports = { SITE, STACK_DIR, launchBrowser, openPage };

if (require.main === module) {
  const args = process.argv.slice(2);
  const routes = args.filter((arg) => !arg.startsWith('--'));
  if (routes.length === 0) {
    console.error('Usage: node browser.cjs [--guest] /path [/path ...]');
    process.exit(1);
  }
  shoot(routes, { guest: args.includes('--guest') }).catch((error) => {
    console.error(error);
    process.exit(1);
  });
}
