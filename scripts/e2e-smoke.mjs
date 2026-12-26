import { _electron as electron } from 'playwright-core';
import { createRequire } from 'node:module';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const electronPath = require('electron');
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const outDir = path.join(root, '.scratch', 'e2e');
fs.mkdirSync(outDir, { recursive: true });
const profileDir = path.join(root, '.scratch', 'test-profile');
fs.rmSync(profileDir, { recursive: true, force: true });

const env = { ...process.env };
delete env.ELECTRON_RUN_AS_NODE;
delete env.ELECTRON_ENABLE_LOGGING;

const app = await electron.launch({
  executablePath: electronPath,
  args: ['.', '--user-data-dir=' + profileDir],
  cwd: root,
  env,
});

const page = await app.firstWindow();
page.on('console', (msg) => console.log('[renderer]', msg.type(), msg.text()));
page.on('pageerror', (err) => console.log('[pageerror]', err.message));

await page.waitForSelector('.welcome', { timeout: 30000 });
await page.waitForTimeout(900);
await page.screenshot({ path: path.join(outDir, '01-welcome.png') });
console.log('Window title:', await page.title());
console.log('Size:', await app.evaluate(({ BrowserWindow }) => {
  const win = BrowserWindow.getAllWindows()[0];
  return { bounds: win.getBounds(), visible: win.isVisible(), alwaysOnTop: win.isAlwaysOnTop() };
}));

await page.getByRole('button', { name: /Try a sample passage/i }).click();
await page.waitForSelector('.reader-split', { timeout: 15000 });
await page.waitForTimeout(2200);
await page.screenshot({ path: path.join(outDir, '02-reader-offline.png') });

const token = page.locator('.token', { hasText: '推し' }).first();
await token.hover();
await page.waitForTimeout(1400);
await page.screenshot({ path: path.join(outDir, '03-hover-push.png') });
console.log('Hover card text:', (await page.locator('.hover-card').innerText()).replace(/\n+/g, ' | '));

await token.click();
await page.waitForTimeout(500);
await page.screenshot({ path: path.join(outDir, '04-pinned-sentence.png') });

await page.getByRole('button', { name: 'Open settings' }).click();
await page.waitForTimeout(450);
await page.screenshot({ path: path.join(outDir, '05-settings.png') });
await page.getByRole('button', { name: /Capture & OCR/i }).click();
await page.waitForTimeout(350);
await page.screenshot({ path: path.join(outDir, '06-settings-capture.png') });
await page.getByRole('button', { name: 'Reading', exact: true }).click();
await page.waitForTimeout(300);
await page.screenshot({ path: path.join(outDir, '07-settings-reading.png') });
await page.getByRole('button', { name: 'About', exact: true }).click();
await page.waitForTimeout(300);
await page.screenshot({ path: path.join(outDir, '08-settings-about.png') });
await page.keyboard.press('Escape');
await page.waitForTimeout(300);

console.log('Done smoke. Output:', outDir);
await app.close();
