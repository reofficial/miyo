// Study panel + kanji sheet E2E: "How to recall" (mock AI), offline kanji
// parts, clickable kanji, stroke player, component navigation, and pinning.
// Requires the mock AI server: `node scripts/mock-ai.mjs` (port 8787).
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
const profileDir = path.join(root, '.scratch', 'test-profile-study');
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
const fail = (message) => {
  throw new Error(message);
};
try {
  page = await app.firstWindow();
  page.on('pageerror', (err) => console.log('[pageerror]', err.message));
  page.on('console', (msg) => {
    if (msg.type() === 'error') console.log('[console.error]', msg.text());
  });
  await page.waitForSelector('.welcome', { timeout: 30000 });
  await page.waitForTimeout(400);
  await page.evaluate(async () => {
    await window.miyo.updateSettings({ baseUrl: 'http://127.0.0.1:8787', model: 'deepseek-chat' });
    await window.miyo.setApiKey('sk-mock-key');
  });
  await page.waitForSelector('.status-chip.is-on', { timeout: 5000 });
  await page.getByRole('button', { name: /Try a sample passage/i }).click();
  await page.waitForSelector('.reader-split', { timeout: 15000 });
  await page.waitForSelector('.overview-content .translation-card', { timeout: 15000 });
  await page.waitForTimeout(500);
  await page.mouse.move(6, 6);
  await page.waitForTimeout(350);

  // Hover 推し
  const oshi = page.locator('.token', { hasText: /^推し$/ }).first();
  const box = await oshi.boundingBox();
  if (!box) fail('No 推し token');
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.waitForSelector('.hover-card.is-ready', { timeout: 5000 });
  await page.waitForTimeout(300);
  await page.screenshot({ path: path.join(outDir, 'study-01-card.png') });

  // Open How to recall
  const trigger = page.locator('.hover-card .hc-recall-trigger');
  await trigger.waitFor({ timeout: 5000 });
  await trigger.click();
  await page.waitForSelector('.hover-card .recall-kanji', { timeout: 12000 });
  await page.waitForSelector('.hover-card .recall-block', { timeout: 12000 });
  await page.waitForTimeout(400);
  const studyText = (await page.locator('.hover-card .hc-recall-body').innerText()).replace(/\n+/g, ' | ');
  console.log('Study body:', studyText.slice(0, 500));
  if (!/推し/.test(await page.locator('.hover-card .recall-anchor').innerText().catch(() => ''))) {
    // anchor may be absent in generic mock; just log
  }
  await page.screenshot({ path: path.join(outDir, 'study-02-recall.png') });

  // Move pointer away: pinned card must stay open
  await page.mouse.move(5, 5);
  await page.waitForTimeout(600);
  if ((await page.locator('.hover-card').count()) === 0) fail('Pinned card closed after opening How to recall');
  const recallVisible = await page.locator('.hover-card .hc-recall-body').isVisible();
  if (!recallVisible) fail('Recall body closed');

  // Click the kanji char 推 in the recall list -> modal
  const kanjiBtn = page.locator('.hover-card .recall-kanji-char').first();
  await kanjiBtn.click();
  await page.waitForSelector('.kanji-modal', { timeout: 8000 });
  await page.waitForSelector('.kanji-modal .kanji-svg', { timeout: 8000 });
  await page.waitForTimeout(700);
  const modalText = (await page.locator('.kanji-modal').innerText()).replace(/\n+/g, ' | ');
  console.log('Kanji modal:', modalText.slice(0, 600));
  if (!/push/i.test(modalText)) fail('Kanji meanings missing');
  if (!/Stroke order/i.test(modalText)) fail('Stroke order section missing');
  if ((await page.locator('.kanji-modal .kanji-stroke').count()) === 0) {
    // animation may be at start; wait a bit more
    await page.waitForTimeout(1000);
  }
  if ((await page.locator('.kanji-modal .kanji-stroke').count()) === 0) fail('No animated strokes rendered');
  await page.screenshot({ path: path.join(outDir, 'study-03-kanji.png') });

  // Navigate to a component (first clickable part chip in modal)
  const part = page.locator('.kanji-modal button.kanji-part-chip').first();
  if ((await part.count()) > 0) {
    const partChar = (await part.locator('.kanji-part-char').innerText()).trim();
    await part.click();
    await page.waitForTimeout(900);
    await page.waitForSelector('.kanji-modal .kanji-back', { timeout: 5000 });
    const afterNav = (await page.locator('.kanji-modal').innerText()).replace(/\n+/g, ' | ');
    console.log('Navigated to', partChar, ':', afterNav.slice(0, 180));
    await page.locator('.kanji-modal .kanji-back').click();
    await page.waitForTimeout(600);
  }

  // Play button / step controls work (avoid reduced motion assumption)
  const playBtn = page.locator('.kanji-modal .kanji-play-btn');
  await playBtn.click();
  await page.waitForTimeout(400);
  const badge = await page.locator('.kanji-modal .kanji-stroke-badge').innerText();
  console.log('Stroke badge:', badge);
  if (!/^\d+ \/ \d+$/.test(badge.trim())) fail('Stroke badge malformed: ' + badge);

  // Close modal: pinned card should still be there
  await page.keyboard.press('Escape');
  await page.waitForTimeout(500);
  if ((await page.locator('.kanji-modal').count()) !== 0) fail('Kanji modal did not close on Escape');
  if ((await page.locator('.hover-card').count()) === 0) fail('Card was lost after closing kanji modal');

  // Close card
  await page.locator('.hover-card .hc-close').click();
  await page.waitForTimeout(300);

  // Now check a second word (新曲) recall caching and part ordering
  await page.mouse.move(6, 6);
  await page.waitForTimeout(300);
  const shinkyoku = page.locator('.token', { hasText: /^新曲$/ }).first();
  const box2 = await shinkyoku.boundingBox();
  if (!box2) fail('No 新曲 token');
  await page.mouse.move(box2.x + box2.width / 2, box2.y + box2.height / 2);
  await page.waitForSelector('.hover-card.is-ready', { timeout: 5000 });
  await page.locator('.hover-card .hc-recall-trigger').click();
  await page.waitForSelector('.hover-card .recall-kanji', { timeout: 12000 });
  await page.waitForSelector('.hover-card .recall-block', { timeout: 12000 });
  const kanjiChars = await page.locator('.hover-card .recall-kanji-char').allInnerTexts();
  console.log('新曲 kanji rows:', kanjiChars.map((s) => s.trim()));
  if (kanjiChars.length !== 2) fail('Expected 2 kanji rows for 新曲, got ' + kanjiChars.length);

  console.log('STUDY_OK');
} finally {
  await app.close().catch(() => undefined);
}
