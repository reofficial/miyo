import { _electron as electron } from 'playwright-core';
import { createRequire } from 'node:module';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const electronPath = require('electron');
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const shots = path.join(root, 'docs', 'screenshots');
fs.mkdirSync(shots, { recursive: true });
const profileDir = path.join(root, '.scratch', 'test-profile-docs');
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
  await page.waitForSelector('.welcome', { timeout: 30000 });
  await page.waitForTimeout(350);

  // Settings → Sensei with the default provider and no key yet.
  await page.getByRole('button', { name: 'Open settings' }).click();
  await page.waitForSelector('.settings-modal');
  await page.getByRole('button', { name: 'Sensei', exact: true }).click();
  await page.waitForTimeout(450);
  await page.mouse.move(35, 35);
  await page.waitForTimeout(200);
  await page.screenshot({ path: path.join(shots, 'settings-sensei.png') });
  await page.keyboard.press('Escape');
  await page.waitForTimeout(350);
  // Closing the modal returns focus to the Settings button, which can leave its
  // tooltip visible in the welcome shot. Click the empty background and blur.
  await page.mouse.click(560, 650);
  await page.evaluate(() => {
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
  });
  await page.waitForTimeout(250);

  await page.evaluate(async () => {
    await window.miyo.updateSettings({ baseUrl: 'http://127.0.0.1:8787', model: 'deepseek-chat' });
    await window.miyo.setApiKey('sk-mock-key');
  });
  await page.waitForSelector('.status-chip.is-on', { timeout: 5000 });
  await page.waitForTimeout(400);
  await page.mouse.move(600, 715);
  await page.waitForTimeout(250);
  await page.screenshot({ path: path.join(shots, 'welcome.png') });

  // Install the local Japanese voice from Hugging Face for the voice settings
  // and playback screenshots. Offline doc captures can still proceed: the
  // Voice tab then shows its empty state.
  let voiceReady = false;
  try {
    voiceReady = await page.evaluate(async () => {
      const state = await window.miyo.installTtsModel('supertonic-3-ja');
      return state.activeModelId === 'supertonic-3-ja';
    });
  } catch (error) {
    console.warn('Voice install skipped for docs capture:', error?.message ?? error);
  }
  console.log('Voice ready for docs:', voiceReady);

  await page.getByRole('button', { name: /Try a sample passage/i }).click();
  await page.waitForSelector('.overview-content .translation-card', { timeout: 15000 });
  await page.waitForTimeout(500);
  await page.mouse.move(330, 610);
  await page.waitForTimeout(250);
  await page.screenshot({ path: path.join(shots, 'overview.png') });

  // Open sentence 2 in Sensei, then pin 推し (Sensei corrects the tokenizer's
  // lemma). Pinning the word leaves the sentence breakdown on the right.
  await page.locator('.sentence-row').nth(1).click();
  await page.waitForSelector('.sentence-view .wb-row', { timeout: 15000 });
  await page.waitForTimeout(350);
  const oshi = page.locator('.token', { hasText: /^推し$/ }).first();
  await oshi.hover();
  await page.waitForSelector('.hover-card.is-ready');
  await oshi.click();
  await page.waitForSelector('.hover-card.is-ready.is-pinned', { timeout: 3000 });
  await page.waitForFunction(() => {
    const card = document.querySelector('.hover-card');
    const btn = card?.querySelector('.hc-save-btn');
    return card && btn && !btn.hasAttribute('disabled') && !card.querySelector('.hc-dict-loading');
  }, { timeout: 12000 });
  await page.mouse.move(90, 560);
  await page.waitForTimeout(300);
  await page.screenshot({ path: path.join(shots, 'sentence-breakdown.png') });

  // "How to recall" study panel + offline kanji sheet for the pinned word.
  await page.locator('.hover-card .hc-recall-trigger').click();
  await page.waitForSelector('.hover-card .study-usage', { timeout: 12000 });
  await page.waitForSelector('.hover-card .study-mnemonics .mnemonic-card', { timeout: 12000 });
  await page.mouse.move(90, 560);
  await page.waitForTimeout(500);
  await page.screenshot({ path: path.join(shots, 'recall.png') });

  // Resize the card so the README can show that typography scales with it.
  // Drag the corner grip 120 px wider, capture, then double-click to reset.
  const gripBox = await page.locator('.hover-card .hc-resize').boundingBox();
  if (!gripBox) throw new Error('Card resize grip missing');
  await page.mouse.move(gripBox.x + gripBox.width / 2, gripBox.y + gripBox.height / 2);
  await page.mouse.down();
  await page.mouse.move(gripBox.x + gripBox.width / 2 + 120, gripBox.y + gripBox.height / 2, { steps: 10 });
  await page.waitForTimeout(350);
  await page.mouse.up();
  await page.waitForTimeout(500);
  await page.mouse.move(90, 560);
  await page.waitForTimeout(250);
  await page.screenshot({ path: path.join(shots, 'card-size.png') });
  console.log('Card width for card-size screenshot:', await page.locator('.hover-card').getAttribute('data-card-width'));
  await page.locator('.hover-card .hc-resize').dblclick();
  await page.waitForTimeout(400);

  await page.locator('.hover-card .recall-kanji-char').first().click();
  await page.waitForSelector('.kanji-modal .kanji-svg', { timeout: 10000 });
  await page.waitForTimeout(900);
  await page.screenshot({ path: path.join(shots, 'kanji.png') });
  await page.keyboard.press('Escape');
  await page.waitForSelector('.kanji-modal', { state: 'detached', timeout: 5000 });
  await page.waitForTimeout(350);

  // Save 推し, then save two more words from other sentences for the library shot.
  await page.locator('.hc-save-btn').click();
  await page.waitForTimeout(250);
  await page.keyboard.press('Escape');
  await page.locator('.sentence-back').click();
  await page.waitForSelector('.overview-content');

  async function saveFromSentence(sentenceIndex, rowIndex) {
    await page.locator('.sentence-row').nth(sentenceIndex).click();
    await page.waitForSelector('.sentence-view .wb-row', { timeout: 15000 });
    await page.waitForTimeout(350);
    const row = page.locator('.wb-row').nth(rowIndex);
    await row.hover();
    await page.waitForSelector('.hover-card.is-ready');
    await page.waitForFunction(() => {
      const card = document.querySelector('.hover-card');
      const btn = card?.querySelector('.hc-save-btn');
      return card && btn && !btn.hasAttribute('disabled') && !card.querySelector('.hc-dict-loading');
    }, { timeout: 12000 });
    await row.click();
    await page.waitForTimeout(200);
    await page.locator('.hc-save-btn').click();
    await page.waitForTimeout(250);
    await page.keyboard.press('Escape');
    await page.waitForTimeout(150);
    await page.locator('.sentence-back').click();
    await page.waitForSelector('.overview-content');
  }

  await saveFromSentence(0, 0); // 今日 in sentence 1
  await saveFromSentence(2, 2); // 頑張ろ in sentence 3

  // Let the toast fade, then capture the library.
  await page.waitForTimeout(3200);
  await page.getByRole('button', { name: 'Open your vocabulary library' }).click();
  await page.waitForSelector('.library-item');
  await page.waitForTimeout(450);
  await page.mouse.move(35, 35);
  await page.waitForTimeout(200);
  await page.screenshot({ path: path.join(shots, 'library.png') });
  console.log('Library items:', await page.locator('.library-item').count());

  // Study view for 推し: standalone usage, multiple mnemonics, examples and
  // per-kanji hooks, available without the original passage.
  await page.locator('.library-item', { hasText: '推し' }).first().click();
  await page.waitForTimeout(300);
  await page.locator('.library-view-tab', { hasText: 'Study' }).click();
  await page.waitForSelector('.library-study .study-usage', { timeout: 12000 });
  await page.waitForSelector('.library-study .study-mnemonics .mnemonic-card', { timeout: 12000 });
  await page.waitForSelector('.library-study .recall-kanji', { timeout: 12000 });
  await page.mouse.move(35, 35);
  await page.waitForTimeout(500);
  await page.screenshot({ path: path.join(shots, 'library-study.png') });
  await page.getByRole('button', { name: 'Close library' }).click();
  await page.waitForTimeout(300);

  // Settings → Voice, Reading, Capture & OCR, About.
  await page.getByRole('button', { name: 'Open settings' }).click();
  await page.waitForSelector('.settings-modal');
  await page.getByRole('button', { name: 'Voice', exact: true }).click();
  await page.waitForSelector('.voice-tab');
  if (voiceReady) await page.waitForSelector('.voice-control-card', { timeout: 8000 });
  await page.waitForTimeout(600);
  await page.mouse.move(35, 35);
  await page.waitForTimeout(200);
  await page.screenshot({ path: path.join(shots, 'settings-voice.png') });
  await page.getByRole('button', { name: 'Reading', exact: true }).click();
  await page.waitForTimeout(450);
  await page.mouse.move(35, 35);
  await page.waitForTimeout(200);
  await page.screenshot({ path: path.join(shots, 'settings-reading.png') });
  await page.getByRole('button', { name: /Capture & OCR/i }).click();
  await page.waitForTimeout(450);
  await page.screenshot({ path: path.join(shots, 'settings-capture.png') });
  await page.getByRole('button', { name: 'About' }).click();
  await page.waitForTimeout(450);
  await page.screenshot({ path: path.join(shots, 'settings-about.png') });
  await page.keyboard.press('Escape');
  await page.waitForTimeout(350);

  // Sumi theme: switch from Reading and capture the reader in low light.
  await page.getByRole('button', { name: 'Open settings' }).click();
  await page.waitForSelector('.settings-modal');
  await page.getByRole('button', { name: 'Reading', exact: true }).click();
  await page.waitForTimeout(350);
  await page.getByRole('button', { name: /Sumi theme/i }).click();
  await page.waitForTimeout(500);
  await page.keyboard.press('Escape');
  await page.waitForTimeout(450);
  await page.evaluate(() => {
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
  });
  await page.mouse.move(330, 610);
  await page.waitForTimeout(350);
  await page.screenshot({ path: path.join(shots, 'theme-sumi.png') });

  console.log('Docs screenshots captured in', shots);
} catch (error) {
  console.error('Docs capture failed:', error);
  if (page && !page.isClosed()) {
    try {
      console.log('STATE:', (await page.locator('body').innerText()).replace(/\n+/g, ' | ').slice(0, 1000));
    } catch {}
  }
  process.exitCode = 1;
} finally {
  await app.close().catch(() => undefined);
}
