// Packaged-build check for the background updater.
// Serves a tiny fake "9.9.9" release over a local HTTP feed, points the
// packaged app at it with MIYO_UPDATE_URL, and verifies that Miyo downloads it
// and surfaces the "ready to restart" state. It does NOT run the fake installer.
//
// Run `npm run dist` first, then: node scripts/e2e-updater.mjs

import { _electron as electron } from 'playwright-core';
import { createRequire } from 'node:module';
import http from 'node:http';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const exe = path.join(root, 'release', 'win-unpacked', 'Miyo.exe');
if (!fs.existsSync(exe)) {
  console.error('Packaged build not found. Run `npm run dist` first.');
  process.exit(2);
}
const outDir = path.join(root, '.scratch', 'e2e');
fs.mkdirSync(outDir, { recursive: true });
const profileDir = path.join(root, '.scratch', 'test-profile-updater');
const feedDir = path.join(root, '.scratch', 'updater-feed');
const cacheDir = path.join(root, '.scratch', 'updater-cache');
fs.rmSync(profileDir, { recursive: true, force: true });
fs.rmSync(feedDir, { recursive: true, force: true });
fs.rmSync(cacheDir, { recursive: true, force: true });
fs.mkdirSync(feedDir, { recursive: true });

const FAKE_VERSION = '9.9.9';
const installerName = `Miyo-Setup-${FAKE_VERSION}.exe`;
const payload = crypto.randomBytes(1024 * 512);
const sha512 = crypto.createHash('sha512').update(payload).digest('base64');
fs.writeFileSync(path.join(feedDir, installerName), payload);
const feedYaml = `version: ${FAKE_VERSION}
files:
  - url: ${installerName}
    sha512: ${sha512}
    size: ${payload.length}
path: ${installerName}
sha512: ${sha512}
releaseDate: '2026-12-27T00:00:00.000Z'
`;
fs.writeFileSync(path.join(feedDir, 'latest.yml'), feedYaml);

const server = http.createServer((req, res) => {
  const pathname = decodeURIComponent(new URL(req.url || '/', 'http://localhost').pathname);
  const file = pathname === '/latest.yml' ? path.join(feedDir, 'latest.yml') : path.join(feedDir, path.basename(pathname));
  if (!fs.existsSync(file)) {
    res.writeHead(404, { 'Content-Type': 'text/plain' });
    res.end('not found');
    return;
  }
  const stat = fs.statSync(file);
  res.writeHead(200, {
    'Content-Type': 'application/octet-stream',
    'Content-Length': stat.size,
    'Cache-Control': 'no-store',
  });
  if (req.method === 'HEAD') {
    res.end();
    return;
  }
  fs.createReadStream(file).pipe(res);
});
await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
const port = server.address().port;
const feedUrl = `http://127.0.0.1:${port}`;
console.log('Fake update feed:', feedUrl, 'version', FAKE_VERSION);

const env = { ...process.env };
delete env.ELECTRON_RUN_AS_NODE;
delete env.ELECTRON_ENABLE_LOGGING;
env.MIYO_UPDATE_URL = feedUrl;
env.MIYO_UPDATER_NO_AUTO_INSTALL = '1'; // never run the dummy installer on quit
delete env.MIYO_DISABLE_UPDATER;

let app;
let page;
let exitCode = 0;
try {
  app = await electron.launch({ executablePath: exe, args: ['--user-data-dir=' + profileDir], env });
  page = await app.firstWindow();
  await page.waitForSelector('.welcome', { timeout: 30000 });
  await page.getByRole('button', { name: 'Open settings' }).click();
  await page.waitForSelector('.settings-modal');
  await page.getByRole('button', { name: 'About' }).click();
  await page.waitForSelector('.about-updates');
  await page.waitForTimeout(400);

  const before = await page.evaluate(() => window.miyo.getUpdateState());
  console.log('Updater before check:', JSON.stringify(before));
  if (before.canCheck !== true) throw new Error('Packaged updater should be checkable');

  await page.getByRole('button', { name: /Check for updates|Check again|Try again/i }).click();

  let state;
  const deadline = Date.now() + 45000;
  while (Date.now() < deadline) {
    state = await page.evaluate(() => window.miyo.getUpdateState());
    if (state.status === 'downloaded') break;
    if (state.status === 'error') throw new Error('Updater error: ' + state.message);
    await page.waitForTimeout(500);
  }
  if (!state || state.status !== 'downloaded') {
    throw new Error('Updater did not reach downloaded state: ' + JSON.stringify(state));
  }
  console.log('Updater state:', JSON.stringify(state));
  if (state.latestVersion !== FAKE_VERSION) throw new Error('Wrong update version: ' + state.latestVersion);
  if (state.progress !== 100) throw new Error('Expected 100% progress, got ' + state.progress);

  await page.waitForTimeout(500);
  await page.mouse.move(35, 35);
  await page.waitForTimeout(200);
  const aboutText = (await page.locator('.about-updates').innerText()).replace(/\n+/g, ' | ');
  console.log('About updates panel:', aboutText);
  if (!aboutText.includes(FAKE_VERSION)) throw new Error('Update version missing from About panel');
  if (!/Restart & install/i.test(aboutText)) throw new Error('Restart & install button missing');
  await page.screenshot({ path: path.join(outDir, '65-updater-ready.png') });
  console.log('Updater E2E complete (download only; fake installer not executed).');
} catch (error) {
  exitCode = 1;
  console.error('Updater E2E failed:', error);
  if (page && !page.isClosed()) {
    try {
      console.log('ABOUT STATE:', (await page.locator('.about-updates').innerText()).replace(/\n+/g, ' | '));
      await page.screenshot({ path: path.join(outDir, '99-updater-failure.png') });
    } catch {}
  }
} finally {
  await app?.close().catch(() => undefined);
  await new Promise((resolve) => server.close(resolve));
  process.exitCode = exitCode;
}
