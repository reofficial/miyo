import { _electron as electron } from 'playwright-core';
import { createRequire } from 'node:module';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const electronPath = require('electron');
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const outDir = path.join(root, '.scratch', 'e2e-themes');
fs.mkdirSync(outDir, { recursive: true });
const profileDir = path.join(root, '.scratch', 'test-profile-themes-e2e');
fs.rmSync(profileDir, { recursive: true, force: true });
const env = { ...process.env };
delete env.ELECTRON_RUN_AS_NODE;
delete env.ELECTRON_ENABLE_LOGGING;

const THEMES = [
  { id: 'washi', label: 'Washi', tone: 'Light' },
  { id: 'indigo', label: 'Indigo', tone: 'Light' },
  { id: 'sumi', label: 'Sumi', tone: 'Dark' },
  { id: 'clover', label: 'Clover', tone: 'Light' },
];

function fail(message) {
  throw new Error(message);
}

const app = await electron.launch({
  executablePath: electronPath,
  args: ['.', '--user-data-dir=' + profileDir],
  cwd: root,
  env,
});
let page;
try {
  page = await app.firstWindow();
  await page.waitForSelector('.welcome', { timeout: 30000 });
  await page.waitForTimeout(400);
  await page.mouse.move(520, 430);

  const initialTheme = await page.evaluate(() => document.documentElement.dataset.theme);
  if (initialTheme !== 'clover') fail(`Default theme should be clover, got ${initialTheme}`);
  console.log('Default theme:', initialTheme);

  await page.getByRole('button', { name: 'Open settings' }).click();
  await page.getByRole('button', { name: 'Reading', exact: true }).click();
  await page.waitForTimeout(350);

  const themeButtons = page.locator('.theme-option');
  if ((await themeButtons.count()) !== 4) fail('Expected four theme options');
  const cloverPressed = await page.getByRole('button', { name: /Clover theme/i }).getAttribute('aria-pressed');
  if (cloverPressed !== 'true') fail('Clover should be pressed by default');
  console.log('Theme picker:', await themeButtons.count(), 'options, Clover default');

  const captureLooks = new Map();
  for (const theme of THEMES) {
    await page.getByRole('button', { name: new RegExp(`${theme.label} theme`, 'i') }).click();
    await page.waitForTimeout(350);
    const state = await page.evaluate(() => {
      const panel = document.querySelector('.modal-panel');
      const title = document.querySelector('.modal-title');
      const capture = document.querySelector('.capture-btn');
      const prefs = JSON.parse(localStorage.getItem('miyo.prefs.v1') || '{}');
      const style = (el) => (el ? getComputedStyle(el) : null);
      const rgb = (value) => (value.match(/[\d.]+/g) || []).slice(0, 3).map(Number);
      const lum = ([r, g, b]) => {
        const f = (v) => {
          const s = v / 255;
          return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
        };
        return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
      };
      const panelBg = style(panel)?.backgroundColor || '';
      const titleColor = style(title)?.color || '';
      const l1 = lum(rgb(panelBg));
      const l2 = lum(rgb(titleColor));
      const contrast = (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
      return {
        theme: document.documentElement.dataset.theme,
        prefs,
        pressed: document.querySelector('.theme-option[aria-pressed="true"]')?.getAttribute('aria-label'),
        panelBg,
        titleColor,
        contrast,
        captureBg: style(capture)?.backgroundImage || '',
      };
    });
    if (state.theme !== theme.id) fail(`Theme ${theme.id} did not apply (data-theme=${state.theme})`);
    if (state.prefs.theme !== theme.id) fail(`Theme ${theme.id} did not persist in prefs`);
    if (!state.pressed?.toLowerCase().startsWith(theme.label.toLowerCase())) {
      fail(`Theme ${theme.id} aria-pressed state is wrong: ${state.pressed}`);
    }
    if (state.contrast < 7) fail(`Low modal contrast for ${theme.id}: ${state.contrast.toFixed(2)}`);
    captureLooks.set(theme.id, state.captureBg);
    const shot = path.join(outDir, `${theme.id}-reading.png`);
    await page.mouse.move(520, 430);
    await page.screenshot({ path: shot });
    console.log(
      `Theme ${theme.id}: applied, prefs saved, modal contrast ${state.contrast.toFixed(1)}:1, capture ${state.captureBg.slice(0, 60)}...`,
    );
  }
  if (new Set(captureLooks.values()).size !== THEMES.length) {
    fail('Theme changes did not produce distinct capture-button treatments');
  }

  // Persistence: leave Sumi active, reload, and confirm the theme comes back.
  await page.getByRole('button', { name: /Sumi theme/i }).click();
  await page.waitForTimeout(350);
  await page.keyboard.press('Escape');
  await page.waitForTimeout(350);
  await page.reload();
  await page.waitForSelector('.welcome', { timeout: 20000 });
  await page.waitForTimeout(500);
  const persisted = await page.evaluate(() => ({
    theme: document.documentElement.dataset.theme,
    prefs: JSON.parse(localStorage.getItem('miyo.prefs.v1') || '{}'),
  }));
  if (persisted.theme !== 'sumi') fail(`Sumi did not persist across reload (got ${persisted.theme})`);
  console.log('Sumi persisted across reload:', persisted.prefs);
  await page.mouse.move(520, 430);
  await page.screenshot({ path: path.join(outDir, 'sumi-welcome.png') });

  // Minimize button beside close; window must minimize, stay alive, and restore.
  const before = await app.evaluate(({ BrowserWindow }) =>
    BrowserWindow.getAllWindows().map((w) => ({ minimized: w.isMinimized(), visible: w.isVisible() })),
  );
  await page.getByRole('button', { name: 'Minimize Miyo' }).click();
  await page.waitForTimeout(650);
  const minimized = await app.evaluate(({ BrowserWindow }) =>
    BrowserWindow.getAllWindows().map((w) => ({ minimized: w.isMinimized(), visible: w.isVisible() })),
  );
  if (!minimized.some((w) => w.minimized && !w.visible)) {
    fail(`Minimize button did not minimize the reader: ${JSON.stringify(minimized)}`);
  }
  await page.evaluate(() => window.miyo.showReader());
  await page.waitForTimeout(650);
  const restored = await app.evaluate(({ BrowserWindow }) =>
    BrowserWindow.getAllWindows().map((w) => ({ minimized: w.isMinimized(), visible: w.isVisible() })),
  );
  if (!restored.some((w) => !w.minimized && w.visible)) {
    fail(`Reader did not restore after minimize: ${JSON.stringify(restored)}`);
  }
  console.log('Minimize/restore:', JSON.stringify({ before, minimized, restored }));

  // Legacy Yomu prefs key still loads and is mirrored under the Miyo key.
  await page.evaluate(() => {
    localStorage.removeItem('miyo.prefs.v1');
    localStorage.setItem(
      'yomu.prefs.v1',
      JSON.stringify({ theme: 'washi', textSize: 'lg', colorize: false, hoverDelayMs: 700 }),
    );
  });
  await page.reload();
  await page.waitForSelector('.welcome', { timeout: 20000 });
  await page.waitForTimeout(450);
  const legacy = await page.evaluate(() => ({
    theme: document.documentElement.dataset.theme,
    miyo: JSON.parse(localStorage.getItem('miyo.prefs.v1') || '{}'),
  }));
  if (legacy.theme !== 'washi') fail(`Legacy Yomu prefs did not apply: ${JSON.stringify(legacy)}`);
  if (legacy.miyo.theme !== 'washi') fail(`Legacy Yomu prefs were not mirrored: ${JSON.stringify(legacy)}`);
  console.log('Legacy Yomu prefs imported:', legacy.miyo);

  console.log('Theme + minimize E2E complete.');
} catch (error) {
  console.error('Theme/minimize E2E failed:', error);
  process.exitCode = 1;
} finally {
  await app.close().catch(() => undefined);
}
