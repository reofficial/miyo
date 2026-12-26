import { _electron as electron } from 'playwright-core';
import { createRequire } from 'node:module';
import { execFileSync } from 'node:child_process';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const electronPath = require('electron');
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const profileDir = path.join(root, '.scratch', 'test-profile-hotkey');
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
await page.waitForSelector('.welcome', { timeout: 30000 });
await page.waitForTimeout(500);
await page.bringToFront();

const reg = await app.evaluate(({ globalShortcut }) => ({
  altJ: globalShortcut.isRegistered('Alt+J'),
  ctrlAltJ: globalShortcut.isRegistered('Control+Alt+J'),
  ctrlShiftJ: globalShortcut.isRegistered('Control+Shift+J'),
}));
console.log('Global shortcut registration:', reg);
console.log('Welcome hotkeys:', await page.locator('.keycaps').first().innerText());

// Send a real OS-level Alt+J keystroke to the foreground window.
execFileSync(
  'powershell.exe',
  ['-NoProfile', '-NonInteractive', '-Command', "$ws = New-Object -ComObject WScript.Shell; $ws.SendKeys('%j')"],
  { windowsHide: true, timeout: 10000 },
);

let overlays = [];
for (let i = 0; i < 40; i++) {
  overlays = app.windows().filter((w) => w.url().includes('overlay.html'));
  if (overlays.length > 0) break;
  await page.waitForTimeout(150);
}
console.log('Overlay pages after real Alt+J:', overlays.length, overlays.map((w) => w.url().split('displayId=')[1]?.split('&')[0]));
if (overlays.length === 0) throw new Error('Alt+J did not open the overlay');

const overlay = overlays[0];
await overlay.waitForSelector('.overlay');
await page.waitForTimeout(300);
console.log('Reader visible during overlay:', await page.evaluate(() => document.visibilityState));
// Cancel via Escape (the page closes as a result, so ignore the expected error).
await overlay.keyboard.press('Escape').catch(() => undefined);
await page.waitForTimeout(700);
console.log('Reader visible after Esc:', await page.locator('.reader-split, .welcome').isVisible());
console.log('Overlay pages after Esc:', app.windows().filter((w) => w.url().includes('overlay.html')).length);

// Hide to tray with the title bar button, then restore through the bridge.
await page.getByRole('button', { name: 'Hide Miyo to the tray' }).click();
await page.waitForTimeout(300);
console.log('Window hidden to tray:', await app.evaluate(({ BrowserWindow }) => {
  const win = BrowserWindow.getAllWindows().find((w) => w.getTitle().includes('Japanese Reader'));
  return win ? win.isVisible() : null;
}));
await page.evaluate(() => window.miyo.showReader());
await page.waitForTimeout(300);
console.log('Window visible after showReader:', await app.evaluate(({ BrowserWindow }) => {
  const win = BrowserWindow.getAllWindows().find((w) => w.getTitle().includes('Japanese Reader'));
  return win ? win.isVisible() : null;
}));

await app.close();
console.log('Hotkey E2E complete.');
