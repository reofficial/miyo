// Hotkey remapping: record a new shortcut in Settings → Capture & OCR,
// verify global registration + persistence + real OS-level triggering, then
// reset to Alt+J. Also verifies that recording suspends the current shortcut.
import { _electron as electron } from 'playwright-core';
import { createRequire } from 'node:module';
import { execFileSync } from 'node:child_process';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const electronPath = require('electron');
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const profileDir = path.join(root, '.scratch', 'test-profile-hotkey-remap');
fs.rmSync(profileDir, { recursive: true, force: true });
const outDir = path.join(root, '.scratch', 'e2e');
fs.mkdirSync(outDir, { recursive: true });
const env = { ...process.env };
delete env.ELECTRON_RUN_AS_NODE;
delete env.ELECTRON_ENABLE_LOGGING;

let app;
let page;
let exitCode = 0;
try {
  app = await electron.launch({
    executablePath: electronPath,
    args: ['.', '--user-data-dir=' + profileDir],
    cwd: root,
    env,
  });
  page = await app.firstWindow();
  page.on('pageerror', (err) => console.log('[pageerror]', err.message));
  await page.waitForSelector('.welcome', { timeout: 30000 });
  await page.waitForTimeout(500);
  await page.bringToFront();

  const configPath = path.join(profileDir, 'config.json');
  const readConfig = () => JSON.parse(fs.readFileSync(configPath, 'utf8'));
  const readSettings = () => page.evaluate(async () => (await window.miyo.getBootstrap()).settings);
  const waitForSettings = async (predicate, label) => {
    const deadline = Date.now() + 8000;
    let last;
    while (Date.now() < deadline) {
      last = await readSettings();
      if (predicate(last)) return last;
      await page.waitForTimeout(150);
    }
    throw new Error(`Timed out waiting for ${label}: ${JSON.stringify(last)}`);
  };
  const registrations = () =>
    app.evaluate(({ globalShortcut }) => ({
      altJ: globalShortcut.isRegistered('Alt+J'),
      ctrlAltJ: globalShortcut.isRegistered('Control+Alt+J'),
      ctrlShiftJ: globalShortcut.isRegistered('Control+Shift+J'),
      ctrlAltK: globalShortcut.isRegistered('Control+Alt+K'),
    }));

  const defaultSettings = await readSettings();
  console.log('Default shortcut:', defaultSettings.hotkey, '| requested:', defaultSettings.hotkeyRequested);
  if (defaultSettings.hotkey !== 'Alt+J') throw new Error('Fresh profile should default to Alt+J');
  console.log('Default registrations:', await registrations());

  // Open Settings → Capture & OCR.
  await page.getByRole('button', { name: 'Open settings' }).click();
  await page.waitForSelector('.settings-modal');
  await page.getByRole('button', { name: 'Capture & OCR' }).click();
  await page.waitForTimeout(350);
  const captureTab = page.locator('.settings-tab').filter({ hasText: 'Capture shortcut' });
  console.log('Capture card:', (await captureTab.locator('.capture-card').innerText()).replace(/\n+/g, ' | '));
  if ((await page.getByRole('button', { name: 'Change shortcut' }).count()) !== 1) {
    throw new Error('Change shortcut button missing');
  }
  if ((await page.getByRole('button', { name: /Reset to Alt\+J/i }).count()) !== 0) {
    throw new Error('Reset button should be hidden when already at default');
  }

  // Recording suspends the active global shortcut.
  await page.getByRole('button', { name: 'Change shortcut' }).click();
  await page.waitForSelector('.capture-recording', { timeout: 5000 });
  const during = await registrations();
  console.log('Registrations while recording:', during);
  if (during.altJ) throw new Error('Alt+J should be suspended while recording');

  // Validation: a bare letter is rejected and recording stays open.
  await page.keyboard.press('k');
  await page.waitForTimeout(150);
  const err = await page.locator('.capture-shortcut-error').innerText().catch(() => '');
  console.log('Bare-key validation:', err);
  if (!/hold ctrl/i.test(err)) throw new Error('Expected a modifier hint for a bare key');
  if ((await page.locator('.capture-recording').count()) !== 1) throw new Error('Recorder closed too early');

  // Record Ctrl+Alt+K; it should be applied immediately.
  await page.keyboard.down('Control');
  await page.keyboard.down('Alt');
  await page.keyboard.press('k');
  await page.keyboard.up('Alt');
  await page.keyboard.up('Control');
  const settingsAfter = await waitForSettings(
    (s) => s.hotkey === 'Control+Alt+K' && s.hotkeyRequested === 'Control+Alt+K',
    'Ctrl+Alt+K to be saved',
  );
  await page.waitForTimeout(400);
  const after = await registrations();
  const cfgAfter = readConfig();
  console.log('After recording:', { config: cfgAfter.hotkey, settings: settingsAfter.hotkey, registrations: after });
  if (!after.ctrlAltK || after.altJ) throw new Error('Global registration did not switch to Ctrl+Alt+K');
  if (cfgAfter.hotkey !== 'Control+Alt+K') throw new Error('Remapped shortcut did not persist');
  if (settingsAfter.hotkeyFallback) throw new Error('Ctrl+Alt+K should not need a fallback');
  if ((await page.getByRole('button', { name: /Reset to Alt\+J/i }).count()) !== 1) {
    throw new Error('Reset button should appear for a custom shortcut');
  }
  console.log('Capture card after remap:', (await captureTab.locator('.capture-card').innerText()).replace(/\n+/g, ' | '));
  await page.mouse.move(35, 35);
  await page.waitForTimeout(200);
  await page.screenshot({ path: path.join(outDir, '70-hotkey-remap.png') });

  // Close Settings; the new shortcut must trigger a real overlay.
  await page.keyboard.press('Escape');
  await page.waitForTimeout(350);
  await page.bringToFront();
  execFileSync(
    'powershell.exe',
    ['-NoProfile', '-NonInteractive', '-Command', "$ws = New-Object -ComObject WScript.Shell; $ws.SendKeys('^%k')"],
    { windowsHide: true, timeout: 10000 },
  );
  let overlays = [];
  for (let i = 0; i < 40; i++) {
    overlays = app.windows().filter((w) => w.url().includes('overlay.html'));
    if (overlays.length > 0) break;
    await page.waitForTimeout(150);
  }
  console.log('Overlay pages after real Ctrl+Alt+K:', overlays.length);
  if (overlays.length === 0) throw new Error('Remapped Ctrl+Alt+K did not open the overlay');
  const overlay = overlays[0];
  await overlay.waitForSelector('.overlay');
  await overlay.keyboard.press('Escape').catch(() => undefined);
  await page.waitForTimeout(700);
  console.log('Overlay pages after Esc:', app.windows().filter((w) => w.url().includes('overlay.html')).length);

  // Restart with the same profile: the remapped shortcut must register on launch.
  await app.close();
  app = await electron.launch({
    executablePath: electronPath,
    args: ['.', '--user-data-dir=' + profileDir],
    cwd: root,
    env,
  });
  page = await app.firstWindow();
  page.on('pageerror', (err) => console.log('[pageerror]', err.message));
  await page.waitForSelector('.welcome', { timeout: 30000 });
  await page.waitForTimeout(500);
  await page.bringToFront();
  const persistedSettings = await readSettings();
  const persistedRegs = await registrations();
  console.log('After restart:', { shortcut: persistedSettings.hotkey, registrations: persistedRegs });
  if (persistedSettings.hotkey !== 'Control+Alt+K') throw new Error('Remapped shortcut did not survive restart');
  if (!persistedRegs.ctrlAltK || persistedRegs.altJ) {
    throw new Error('Remapped shortcut was not registered on restart');
  }

  // Esc cancels recording without changing the shortcut.
  await page.getByRole('button', { name: 'Open settings' }).click();
  await page.waitForSelector('.settings-modal');
  await page.getByRole('button', { name: 'Capture & OCR' }).click();
  await page.waitForTimeout(300);
  await page.getByRole('button', { name: 'Change shortcut' }).click();
  await page.waitForSelector('.capture-recording');
  await page.keyboard.press('Escape');
  await page.waitForTimeout(500);
  console.log('Registrations after Esc-cancel:', await registrations());
  if ((await page.locator('.capture-recording').count()) !== 0) throw new Error('Escape did not cancel recording');
  if (!(await registrations()).ctrlAltK) throw new Error('Cancelling recording lost Ctrl+Alt+K');
  if (readConfig().hotkey !== 'Control+Alt+K') throw new Error('Cancelling recording changed the shortcut');

  // Reset to Alt+J.
  await page.getByRole('button', { name: /Reset to Alt\+J/i }).click();
  await waitForSettings(
    (s) => s.hotkey === 'Alt+J' && s.hotkeyRequested === 'Alt+J',
    'Alt+J reset',
  );
  await page.waitForTimeout(400);
  const resetRegs = await registrations();
  console.log('After reset:', { config: readConfig().hotkey, registrations: resetRegs });
  if (!resetRegs.altJ || resetRegs.ctrlAltK) throw new Error('Reset to Alt+J did not restore registration');
  if ((await page.getByRole('button', { name: /Reset to Alt\+J/i }).count()) !== 0) {
    throw new Error('Reset button should disappear at default');
  }
  console.log('Hotkey remap E2E complete.');
} catch (error) {
  exitCode = 1;
  console.error('Hotkey remap E2E failed:', error);
  if (page && !page.isClosed()) {
    try {
      console.log('BODY:', (await page.locator('body').innerText()).replace(/\n+/g, ' | ').slice(0, 1200));
      await page.screenshot({ path: path.join(outDir, '97-hotkey-remap-failure.png') });
    } catch {}
  }
} finally {
  await app?.close().catch(() => undefined);
  process.exitCode = exitCode;
}
