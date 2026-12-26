// Recall resilience E2E: offline kanji + CTA without an AI key, recoverable
// auth errors with Settings links, recovery after adding a key, header-kanji
// navigation that keeps the card pinned, and kana-only words.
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
const profileDir = path.join(root, '.scratch', 'test-profile-recall-states');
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
const log = (...args) => console.log(...args);
try {
  page = await app.firstWindow();
  const errors = [];
  page.on('pageerror', (err) => {
    errors.push(err.message);
    console.log('[pageerror]', err.message);
  });
  page.on('console', (msg) => {
    if (msg.type() === 'error') console.log('[console.error]', msg.text());
  });
  await page.waitForSelector('.welcome', { timeout: 30000 });
  await page.waitForTimeout(400);

  const openSample = async () => {
    await page.getByRole('button', { name: /Try a sample passage/i }).click();
    await page.waitForSelector('.reader-split', { timeout: 15000 });
    // No AI key in the first part, so there is no translation card to wait for;
    // let the reading/Sensei layout settle before measuring token coordinates.
    await page.waitForTimeout(900);
    await page.mouse.move(6, 6);
    await page.waitForTimeout(350);
  };
  const hoverWord = async (text) => {
    await page.mouse.move(6, 6);
    await page.waitForTimeout(450);
    const token = page.locator('.token', { hasText: new RegExp(`^${text}$`) }).first();
    let box = await token.boundingBox();
    if (!box) throw new Error('No token ' + text);
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    for (let attempt = 0; attempt < 3; attempt += 1) {
      if ((await page.locator('.hover-card.is-ready').count()) > 0) break;
      await page.waitForTimeout(700);
    }
    if ((await page.locator('.hover-card.is-ready').count()) === 0) {
      await page.mouse.move(6, 6);
      await page.waitForTimeout(400);
      box = await token.boundingBox();
      if (!box) throw new Error('No token after retry ' + text);
      await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
      await page.waitForSelector('.hover-card.is-ready', { timeout: 6000 });
    }
    await page.waitForTimeout(300);
  };

  await openSample();

  // 1) No AI key: How to recall must still offer offline kanji parts + CTA.
  await hoverWord('推し');
  await page.locator('.hover-card .hc-recall-trigger').click();
  await page.waitForSelector('.hover-card .recall-kanji', { timeout: 8000 });
  const noKeyBody = (await page.locator('.hover-card .hc-recall-body').innerText()).replace(/\n+/g, ' | ');
  log('No-key recall:', noKeyBody.slice(0, 280));
  if (!/Add an AI key/i.test(noKeyBody)) throw new Error('No-key CTA missing');
  if ((await page.locator('.hover-card .study-mnemonics .mnemonic-card').count()) !== 0) {
    throw new Error('AI mnemonic shown without key');
  }
  if ((await page.locator('.hover-card .recall-kanji-char').count()) !== 1) throw new Error('Offline kanji row missing');
  await page.screenshot({ path: path.join(outDir, 'recall-state-01-no-key.png') });

  // CTA opens Settings → Sensei.
  await page.locator('.hover-card .study-cta .link-btn').click();
  await page.waitForSelector('.settings-modal', { timeout: 8000 });
  await page.waitForTimeout(400);
  const nav = (await page.locator('.settings-nav-item.is-active').innerText()).trim();
  log('CTA opened settings tab:', nav);
  if (!/Sensei/i.test(nav)) throw new Error('CTA did not open Sensei settings');
  await page.screenshot({ path: path.join(outDir, 'recall-state-02-cta-settings.png') });
  await page.keyboard.press('Escape');
  await page.waitForSelector('.settings-modal', { state: 'detached', timeout: 5000 });
  await page.waitForTimeout(350);

  // 2) Bad key: recall should surface a recoverable error with Settings link.
  await page.evaluate(async () => {
    await window.miyo.updateSettings({ baseUrl: 'http://127.0.0.1:8787', model: 'deepseek-chat' });
    await window.miyo.setApiKey('sk-bad');
  });
  await hoverWord('推し');
  await page.locator('.hover-card .hc-recall-trigger').click();
  await page.waitForSelector('.hover-card .study-error', { timeout: 12000 });
  const errText = (await page.locator('.hover-card .study-error').innerText()).replace(/\n+/g, ' | ');
  log('Bad-key error:', errText);
  if (!/Try again/i.test(errText) || !/Check Settings/i.test(errText)) throw new Error('Recall error actions missing');
  if ((await page.locator('.hover-card .recall-kanji').count()) !== 1) throw new Error('Offline kanji hidden on AI error');
  await page.screenshot({ path: path.join(outDir, 'recall-state-03-error.png') });

  await page.locator('.hover-card .study-error .btn-ghost').click();
  await page.waitForSelector('.settings-modal', { timeout: 8000 });
  await page.waitForTimeout(400);
  const nav2 = (await page.locator('.settings-nav-item.is-active').innerText()).trim();
  if (!/Sensei/i.test(nav2)) throw new Error('Check Settings did not open Sensei');
  // Fix the key through the bridge (as if the user pasted a valid key), close.
  await page.evaluate(async () => window.miyo.setApiKey('sk-mock-key'));
  await page.waitForTimeout(300);
  await page.keyboard.press('Escape');
  await page.waitForSelector('.settings-modal', { state: 'detached', timeout: 5000 });
  await page.waitForTimeout(400);

  // 3) Good key: recall succeeds; header kanji link opens modal; card stays pinned.
  await hoverWord('推し');
  await page.locator('.hover-card .hc-recall-trigger').click();
  await page.waitForSelector('.hover-card .study-mnemonics .mnemonic-card', { timeout: 12000 });
  const goodBody = (await page.locator('.hover-card .hc-recall-body').innerText()).replace(/\n+/g, ' | ');
  log('Recovered recall:', goodBody.slice(0, 240));
  if (/Add an AI key|Could not|rejected/i.test(goodBody)) throw new Error('Recall did not recover with good key');
  await page.locator('.hover-card .hc-word .hc-kanji-link').first().click();
  await page.waitForSelector('.kanji-modal .kanji-svg', { timeout: 8000 });
  await page.waitForTimeout(500);
  const headerKanji = (await page.locator('.kanji-modal').innerText()).replace(/\n+/g, ' | ');
  log('Header kanji modal:', headerKanji.slice(0, 160));
  await page.keyboard.press('Escape');
  await page.waitForSelector('.kanji-modal', { state: 'detached', timeout: 5000 });
  await page.waitForTimeout(400);
  if ((await page.locator('.hover-card.is-pinned').count()) !== 1) throw new Error('Header kanji click did not keep card pinned');
  await page.locator('.hover-card .hc-close').click();
  await page.waitForTimeout(300);

  // 4) Kana-only word with a good key: hooks appear, no kanji rows, no crash.
  await hoverWord('でも');
  await page.locator('.hover-card .hc-recall-trigger').click();
  await page.waitForSelector('.hover-card .study-mnemonics .mnemonic-card', { timeout: 12000 });
  const kanaBody = (await page.locator('.hover-card .hc-recall-body').innerText()).replace(/\n+/g, ' | ');
  log('Kana-only recall:', kanaBody.slice(0, 260));
  if ((await page.locator('.hover-card .recall-kanji').count()) !== 0) throw new Error('Unexpected kanji rows for kana word');
  if (!/Mnemonic|mnemonic/i.test(kanaBody)) throw new Error('Kana-only mnemonic missing');
  if ((await page.locator('.hover-card .study-examples .study-example').count()) < 1) {
    throw new Error('Kana-only example sentence missing');
  }
  await page.screenshot({ path: path.join(outDir, 'recall-state-04-kana.png') });

  if (errors.length) throw new Error('Page errors: ' + errors.join(' | '));
  log('RECALL_STATES_OK');
} finally {
  await app.close().catch(() => undefined);
}
