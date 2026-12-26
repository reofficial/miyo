import { _electron as electron } from 'playwright-core';
import { createRequire } from 'node:module';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';

// Hover-card timing / scrolling UX test. Requires the mock DeepSeek server
// (scripts/mock-deepseek.mjs) for the word-by-word section.
const require = createRequire(import.meta.url);
const electronPath = require('electron');
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const outDir = path.join(root, '.scratch', 'e2e');
fs.mkdirSync(outDir, { recursive: true });
const profileDir = path.join(root, '.scratch', 'test-profile-hover');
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
let page;
try {
  page = await app.firstWindow();
  page.on('pageerror', (err) => console.log('[pageerror]', err.message));
  await page.waitForSelector('.welcome', { timeout: 30000 });
  await page.waitForTimeout(500);
  await page.evaluate(async () => {
    await window.yomu.setApiKey('sk-mock-key');
    await window.yomu.updateSettings({ baseUrl: 'http://127.0.0.1:8787', model: 'deepseek-chat' });
  });
  await page.waitForSelector('.status-chip.is-on', { timeout: 5000 });
  await page.getByRole('button', { name: /Try a sample passage/i }).click();
  await page.waitForSelector('.reader-split', { timeout: 15000 });
  await page.waitForSelector('.overview-content .translation-card', { timeout: 15000 });
  await page.waitForTimeout(500);
  await page.mouse.move(6, 6);
  await page.waitForTimeout(350);

  // 1. Default hover delay: should not appear within 180 ms, should appear at ~400 ms.
  const oshi = page.locator('.token', { hasText: /^推し$/ }).first();
  const oshiBox = await oshi.boundingBox();
  const hoverStart = Date.now();
  await page.mouse.move(oshiBox.x + oshiBox.width / 2, oshiBox.y + oshiBox.height / 2);
  await page.waitForTimeout(180);
  const earlyHoverCards = await page.locator('.hover-card.is-ready').count();
  await page.waitForSelector('.hover-card.is-ready', { timeout: 2500 });
  const hoverElapsed = Date.now() - hoverStart;
  console.log('Default hover delay:', { earlyHoverCards, hoverElapsed });
  if (earlyHoverCards !== 0) throw new Error('Word card opened faster than the default hover delay');
  if (hoverElapsed < 280 || hoverElapsed > 1600) throw new Error(`Unexpected default hover timing: ${hoverElapsed} ms`);

  await page.mouse.move(6, 6);
  await page.waitForTimeout(500);
  if ((await page.locator('.hover-card').count()) !== 0) throw new Error('Hover card did not close after leaving');

  // 2. Clicking a word opens and pins its card immediately (not after the hover delay).
  await page.mouse.move(6, 6);
  await page.waitForTimeout(300);
  const clickStart = Date.now();
  await oshi.click();
  await page.waitForSelector('.hover-card.is-ready.is-pinned', { timeout: 2000 });
  const clickElapsed = Date.now() - clickStart;
  console.log('Click-to-card:', { clickElapsed });
  if (clickElapsed > 350) throw new Error(`Click did not open the card immediately: ${clickElapsed} ms`);
  await page.waitForSelector('.wb-row', { timeout: 15000 });
  await page.waitForTimeout(700);

  // 3. Wheel over a transient hover card scrolls the word-by-word list behind it
  //    and dismisses the card.
  await page.keyboard.press('Escape');
  await page.waitForTimeout(350);
  await page.mouse.move(6, 6);
  await page.waitForTimeout(300);
  await page.locator('.sensei-scroll').evaluate((el) => { el.scrollTop = 0; });
  await page.waitForTimeout(200);
  const firstRow = page.locator('.wb-row').first();
  await firstRow.scrollIntoViewIfNeeded();
  await page.waitForTimeout(250);
  await firstRow.hover();
  await page.waitForSelector('.hover-card.is-ready', { timeout: 3000 });
  if ((await page.locator('.hover-card.is-pinned').count()) !== 0) throw new Error('Hover card unexpectedly pinned');
  const cardBox = await page.locator('.hover-card').boundingBox();
  const beforeWheel = await page.locator('.sensei-scroll').evaluate((el) => ({ top: el.scrollTop, max: el.scrollHeight - el.clientHeight }));
  if (beforeWheel.max < 80) throw new Error('Sensei panel is not scrollable; cannot test wheel forwarding');
  await page.mouse.move(cardBox.x + cardBox.width / 2, cardBox.y + cardBox.height / 2);
  await page.waitForTimeout(150);
  if ((await page.locator('.hover-card.is-pinned').count()) !== 0) throw new Error('Transient card turned pinned while entering');
  await page.mouse.wheel(0, 300);
  await page.waitForTimeout(400);
  const afterWheel = await page.locator('.sensei-scroll').evaluate((el) => ({ top: el.scrollTop, max: el.scrollHeight - el.clientHeight }));
  const cardAfterWheel = await page.locator('.hover-card').count();
  console.log('Wheel over hover card:', { beforeWheel, afterWheel, cardAfterWheel });
  if (afterWheel.top <= beforeWheel.top + 30) throw new Error('Wheel over the hover card did not scroll the word-by-word list');
  if (cardAfterWheel !== 0) throw new Error('Transient hover card should dismiss when scrolling');

  // 4. The hover delay setting: switch to Relaxed (700 ms), verify persistence and timing.
  await page.mouse.move(6, 6);
  await page.waitForTimeout(300);
  await page.getByRole('button', { name: 'Open settings' }).click();
  await page.waitForSelector('.settings-modal');
  await page.getByRole('button', { name: 'Reading', exact: true }).click();
  await page.waitForSelector('.settings-tab');
  if ((await page.getByRole('button', { name: 'Balanced (400 ms)' }).getAttribute('aria-pressed')) !== 'true') {
    throw new Error('Balanced (400 ms) should be the default hover delay');
  }
  await page.getByRole('button', { name: 'Relaxed (700 ms)' }).click();
  await page.waitForTimeout(250);
  const storedPrefs = await page.evaluate(() => JSON.parse(localStorage.getItem('yomu.prefs.v1') || '{}'));
  console.log('Stored prefs after choosing Relaxed:', storedPrefs);
  if (storedPrefs.hoverDelayMs !== 700) throw new Error('Hover delay setting did not persist');
  await page.screenshot({ path: path.join(outDir, '97-hover-delay-setting.png') });
  await page.keyboard.press('Escape');
  await page.waitForTimeout(350);

  await page.mouse.move(6, 6);
  await page.waitForTimeout(300);
  const relaxedStart = Date.now();
  await page.mouse.move(oshiBox.x + oshiBox.width / 2, oshiBox.y + oshiBox.height / 2);
  await page.waitForTimeout(400);
  const earlyRelaxed = await page.locator('.hover-card.is-ready').count();
  await page.waitForSelector('.hover-card.is-ready', { timeout: 2500 });
  const relaxedElapsed = Date.now() - relaxedStart;
  console.log('Relaxed hover delay:', { earlyRelaxed, relaxedElapsed });
  if (earlyRelaxed !== 0) throw new Error('Relaxed delay still opened too early');
  if (relaxedElapsed < 550) throw new Error(`Relaxed delay did not apply: ${relaxedElapsed} ms`);

  await page.mouse.move(6, 6);
  await page.waitForTimeout(300);
  console.log('Hover UX E2E complete.');
} catch (error) {
  console.error('Hover UX E2E failed:', error);
  if (page && !page.isClosed()) {
    try {
      console.log('STATE:', (await page.locator('body').innerText()).replace(/\n+/g, ' | ').slice(0, 1000));
    } catch {}
  }
  process.exitCode = 1;
} finally {
  await app.close().catch(() => undefined);
}
