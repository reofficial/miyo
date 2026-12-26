// Standalone study E2E: context-free Renshuu-style recall content (multiple
// mnemonics, usage, examples, per-kanji mnemonics, related words), own notes,
// kanji sheet navigation, and persistence of notes.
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
  await page.evaluate(async () => {
    await window.miyo.updateSettings({ baseUrl: 'http://127.0.0.1:8787', model: 'deepseek-chat' });
    await window.miyo.setApiKey('sk-mock-key');
  });
  await page.waitForSelector('.status-chip.is-on', { timeout: 5000 });
  await page.getByRole('button', { name: /Try a sample passage/i }).click();
  await page.waitForSelector('.reader-split', { timeout: 15000 });
  await page.waitForSelector('.overview-content .translation-card', { timeout: 15000 });
  await page.waitForTimeout(600);
  await page.mouse.move(6, 6);
  await page.waitForTimeout(350);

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
      console.log('[hover retry]', text);
      await page.mouse.move(6, 6);
      await page.waitForTimeout(400);
      box = await token.boundingBox();
      if (!box) throw new Error('No token after retry ' + text);
      await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
      await page.waitForSelector('.hover-card.is-ready', { timeout: 6000 });
    }
    await page.waitForTimeout(300);
  };

  // 1) Open the standalone study panel for 推し.
  await hoverWord('推し');
  const trigger = page.locator('.hover-card .hc-recall-trigger');
  await trigger.waitFor({ timeout: 5000 });
  const triggerText = (await trigger.innerText()).replace(/\n+/g, ' | ');
  log('Trigger:', triggerText);
  if (!/How to recall/i.test(triggerText)) throw new Error('Recall trigger missing');
  if (!/Standalone|mnemonic/i.test(triggerText)) throw new Error('Recall trigger should say study is standalone');
  await trigger.click();
  await page.waitForSelector('.hover-card .study-panel', { timeout: 8000 });
  await page.waitForSelector('.hover-card .study-usage', { timeout: 12000 });
  await page.waitForSelector('.hover-card .study-examples .study-example', { timeout: 12000 });
  await page.waitForSelector('.hover-card .recall-kanji .mnemonic-card', { timeout: 12000 });
  await page.waitForTimeout(400);

  const mnemonicCount = await page.locator('.hover-card .study-mnemonics > .mnemonic-card').count();
  const usageText = (await page.locator('.hover-card .study-usage').innerText()).replace(/\n+/g, ' ');
  const exampleCount = await page.locator('.hover-card .study-example').count();
  const kanjiRows = await page.locator('.hover-card .recall-kanji').count();
  const kanjiHookCount = await page.locator('.hover-card .recall-kanji .mnemonic-card').count();
  const relatedCount = await page.locator('.hover-card .study-related-list li').count();
  log('Study counts:', { mnemonicCount, exampleCount, kanjiRows, kanjiHookCount, relatedCount });
  if (mnemonicCount < 2) throw new Error('Expected multiple standalone word mnemonics');
  if (exampleCount < 1) throw new Error('Expected at least one standalone example sentence');
  if (kanjiRows !== 1 || kanjiHookCount < 1) throw new Error('Expected per-kanji mnemonics for 推');
  if (relatedCount < 1) throw new Error('Expected local related words for 推');
  if (!/used|casual|noun|register|particle/i.test(usageText)) throw new Error('Usage note missing/unexpected: ' + usageText);

  // Hooks and usage must stand on their own — no references to a sentence/passage.
  const hookTexts = await page.locator('.hover-card .study-panel .mnemonic-card p').allInnerTexts();
  const outsideContext = [usageText, ...hookTexts].join(' ');
  if (/this sentence|the sentence|this passage|the passage|reading context|scene from/i.test(outsideContext)) {
    throw new Error('Study content still depends on the reading context: ' + outsideContext.slice(0, 300));
  }
  const studyText = (await page.locator('.hover-card .study-panel').innerText()).replace(/\n+/g, ' | ');
  log('Study panel:', studyText.slice(0, 520));
  await page.screenshot({ path: path.join(outDir, 'study-01-panel.png') });

  // Multiple kanji mnemonic angles (parts/sound) and clickable parts.
  const partButtons = await page.locator('.hover-card .recall-kanji-parts button.recall-part-chip').count();
  if (partButtons < 1) throw new Error('Expected clickable kanji parts');
  const readings = (await page.locator('.hover-card .recall-kanji-readings').innerText()).replace(/\n+/g, ' | ');
  log('Kanji readings:', readings);

  // 2) Add your own mnemonic; it appears as "Yours" and persists.
  const ownText = 'Mine: push the little bird onto the stage — that is my 推し.';
  await page.locator('.hover-card .study-add-note').click();
  await page.waitForSelector('.hover-card .study-note-input');
  await page.locator('.hover-card .study-note-input').fill(ownText);
  await page.locator('.hover-card .study-note-actions .btn-primary').click();
  await page.waitForSelector('.hover-card .mnemonic-card.is-own', { timeout: 5000 });
  const ownCardText = (await page.locator('.hover-card .mnemonic-card.is-own').innerText()).replace(/\n+/g, ' | ');
  log('Own mnemonic:', ownCardText);
  if (!ownCardText.includes(ownText)) throw new Error('Own mnemonic not saved');
  await page.screenshot({ path: path.join(outDir, 'study-02-own-note.png') });

  // Close and reopen: the AI result and own note should come back from cache.
  await page.locator('.hover-card .hc-close').click();
  await page.waitForTimeout(300);
  await hoverWord('推し');
  await page.locator('.hover-card .hc-recall-trigger').click();
  await page.waitForSelector('.hover-card .mnemonic-card.is-own', { timeout: 5000 });
  await page.waitForSelector('.hover-card .recall-kanji .mnemonic-card', { timeout: 5000 });
  const reopenedOwn = await page.locator('.hover-card .mnemonic-card.is-own').innerText();
  if (!reopenedOwn.includes(ownText)) throw new Error('Own mnemonic did not persist after reopen');

  // 3) Kanji sheet: part navigation, browser-like back/forward buttons + hotkeys.
  await page.locator('.hover-card .recall-kanji-char').first().click();
  await page.waitForSelector('.kanji-modal .kanji-svg', { timeout: 8000 });
  await page.waitForTimeout(500);
  if (!/推/.test(await page.locator('.kanji-modal').innerText())) throw new Error('Wrong kanji sheet');
  const forwardBtn = page.locator('.kanji-modal .modal-nav-btn').nth(1);
  if (!(await forwardBtn.isDisabled())) throw new Error('Forward should be disabled at the root of kanji history');
  await page.locator('.kanji-modal button.kanji-part-chip').first().click();
  await page.waitForTimeout(700);
  const afterPart = await page.locator('.kanji-modal').innerText();
  if (/step 2 of 2/.test(afterPart) === false) throw new Error('Kanji history label missing after part navigation');
  if (!(await forwardBtn.isDisabled())) throw new Error('Forward should still be disabled after moving forward');
  await page.screenshot({ path: path.join(outDir, 'study-03-kanji-part.png') });

  await page.keyboard.press('Alt+ArrowLeft');
  await page.waitForTimeout(600);
  const afterBack = await page.locator('.kanji-modal').innerText();
  if (!/推/.test(afterBack) || /step 2 of 2/.test(afterBack)) throw new Error('Alt+Left did not go back to 推');
  if (await forwardBtn.isDisabled()) throw new Error('Forward should be enabled after going back');
  await page.keyboard.press('Alt+ArrowRight');
  await page.waitForTimeout(600);
  if (!/step 2 of 2/.test(await page.locator('.kanji-modal').innerText())) {
    throw new Error('Alt+Right did not go forward to the part');
  }
  await page.keyboard.press('Backspace');
  await page.waitForTimeout(600);
  if (!/推/.test(await page.locator('.kanji-modal').innerText())) throw new Error('Backspace did not go back');
  // Back at the history root closes the sheet, leaving the pinned card/panel.
  await page.keyboard.press('Backspace');
  await page.waitForSelector('.kanji-modal', { state: 'detached', timeout: 5000 });
  await page.waitForTimeout(400);
  if ((await page.locator('.hover-card.is-pinned').count()) !== 1) throw new Error('Card was lost after closing kanji history');
  if ((await page.locator('.hover-card .study-panel').count()) !== 1) throw new Error('Study panel closed after kanji sheet');
  await page.locator('.hover-card .hc-close').click();
  await page.waitForTimeout(300);

  // 4) Multi-kanji word: two rows, each with its own hooks.
  await hoverWord('新曲');
  await page.locator('.hover-card .hc-recall-trigger').click();
  await page.waitForSelector('.hover-card .study-usage', { timeout: 12000 });
  await page.waitForSelector('.hover-card .recall-kanji .mnemonic-card', { timeout: 12000 });
  const chars = await page.locator('.hover-card .recall-kanji-char').allInnerTexts();
  const perKanjiHooks = await page.locator('.hover-card .recall-kanji .mnemonic-card').count();
  log('新曲 study:', { chars: chars.map((s) => s.trim()), perKanjiHooks });
  if (chars.length !== 2) throw new Error('Expected 2 kanji rows for 新曲');
  if (perKanjiHooks < 2) throw new Error('Expected per-kanji mnemonics for both kanji');

  if (errors.length) throw new Error('Page errors: ' + errors.join(' | '));
  log('STUDY_OK');
} finally {
  await app.close().catch(() => undefined);
}
