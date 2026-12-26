// Browser-like navigation E2E: Backspace / Alt+← / Alt+→ for sentence view,
// kanji parts, Library views/kanji sheets, Settings tabs/recording, plus input
// fields keeping their normal editing keys. Requires the mock AI server.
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
const profileDir = path.join(root, '.scratch', 'test-profile-nav');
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

  const overviewVisible = async () => (await page.locator('.overview-content').count()) > 0;
  const waitOverview = async () => {
    await page.waitForSelector('.overview-content', { timeout: 10000 });
    await page.waitForTimeout(250);
  };
  const waitSentence = async (n) => {
    await page.waitForSelector('.sentence-view .sentence-focus', { timeout: 12000 });
    await page.waitForTimeout(350);
    const count = (await page.locator('.sentence-count').innerText()).replace(/\s+/g, ' ').trim();
    if (!new RegExp(`Sentence ${n} of 3`, 'i').test(count)) {
      throw new Error(`Expected sentence ${n}, got: ${count}`);
    }
  };

  // 1) Sentence breakdown: back to overview, forward again, and sentence history.
  await page.locator('.sentence-row').nth(1).click();
  await waitSentence(2);
  await page.keyboard.press('Alt+ArrowLeft');
  await waitOverview();
  if (await page.locator('.sentence-view').count()) throw new Error('Alt+Left did not leave sentence view');
  await page.keyboard.press('Alt+ArrowRight');
  await waitSentence(2);
  log('Sentence back/forward: OK');
  await page.keyboard.press('Alt+ArrowLeft');
  await waitOverview();
  await page.locator('.sentence-row').nth(2).click();
  await waitSentence(3);
  await page.keyboard.press('Alt+ArrowLeft');
  await waitSentence(2);
  await page.keyboard.press('Alt+ArrowLeft');
  await waitOverview();
  await page.keyboard.press('Alt+ArrowRight');
  await waitSentence(2);
  await page.keyboard.press('Backspace');
  await waitOverview();
  log('Sentence multi-step alt-left/backspace history: OK');

  // 2) Save 新曲 with an own mnemonic; typing Backspace must edit, not navigate.
  await page.mouse.move(6, 6);
  await page.waitForTimeout(500);
  const shinkyoku = page.locator('.token', { hasText: /^新曲$/ }).first();
  let box = await shinkyoku.boundingBox();
  if (!box) throw new Error('No 新曲 token');
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  // The sentence change glides the Sensei pane; give the hover a retry in case
  // the pointer landed while the previous panel was still settling.
  for (let attempt = 0; attempt < 3; attempt += 1) {
    if ((await page.locator('.hover-card.is-ready').count()) > 0) break;
    await page.waitForTimeout(900);
  }
  if ((await page.locator('.hover-card.is-ready').count()) === 0) {
    await page.mouse.move(6, 6);
    await page.waitForTimeout(350);
    box = await shinkyoku.boundingBox();
    if (!box) throw new Error('No 新曲 token after retry');
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await page.waitForSelector('.hover-card.is-ready', { timeout: 6000 });
  }
  await page.waitForTimeout(350);
  await page.locator('.hover-card .hc-recall-trigger').click();
  await page.waitForSelector('.hover-card .study-usage', { timeout: 12000 });
  await page.locator('.hover-card .study-add-note').click();
  const noteInput = page.locator('.hover-card .study-note-input');
  await noteInput.fill('abc');
  await page.keyboard.press('Backspace');
  if ((await noteInput.inputValue()) !== 'ab') throw new Error('Backspace did not edit the note textarea');
  if ((await page.locator('.hover-card').count()) !== 1) throw new Error('Backspace in textarea closed the card');
  const ownNote = 'Mine for 新曲: a shiny new tune on repeat.';
  await noteInput.fill(ownNote);
  await page.locator('.hover-card .study-note-actions .btn-primary').click();
  await page.waitForSelector('.hover-card .mnemonic-card.is-own', { timeout: 5000 });
  await page.waitForFunction(() => {
    const btn = document.querySelector('.hover-card .hc-save-btn');
    return btn && !btn.hasAttribute('disabled');
  }, { timeout: 12000 });
  await page.locator('.hover-card .hc-save-btn').click();
  await page.waitForTimeout(300);
  await page.locator('.hover-card .hc-close').click();
  await page.waitForTimeout(350);

  // 3) Library: Details ↔ Study history, own note, nested kanji sheet.
  await page.getByRole('button', { name: 'Open your vocabulary library' }).click();
  await page.waitForSelector('.library-modal', { timeout: 8000 });
  await page.waitForSelector('.library-item', { timeout: 5000 });
  await page.waitForTimeout(350);

  // Search input keeps Backspace.
  const search = page.locator('.library-search input');
  await search.click();
  await search.fill('新');
  await page.keyboard.press('Backspace');
  if ((await search.inputValue()) !== '') throw new Error('Backspace did not edit the library search field');
  if ((await page.locator('.library-modal').count()) !== 1) throw new Error('Backspace in search closed the library');

  const selectedTab = async () =>
    (await page.locator('.library-view-tab[aria-selected="true"]').innerText()).replace(/\s+/g, ' ').trim();
  await page.locator('.library-view-tab', { hasText: 'Study' }).click();
  await page.waitForSelector('.library-study .study-usage', { timeout: 12000 });
  await page.waitForSelector('.library-study .mnemonic-card.is-own', { timeout: 12000 });
  await page.waitForSelector('.library-study .recall-kanji', { timeout: 12000 });
  const ownInLibrary = await page.locator('.library-study .mnemonic-card.is-own').innerText();
  if (!ownInLibrary.includes(ownNote)) throw new Error('Own mnemonic missing in library study');
  log('Library Study view loaded with own mnemonic.');
  await page.screenshot({ path: path.join(outDir, 'nav-01-library-study.png') });

  // Nested kanji sheet over Library: history, then Escape closes only the sheet.
  await page.locator('.library-study .recall-kanji-char').first().click();
  await page.waitForSelector('.kanji-modal .kanji-svg', { timeout: 8000 });
  await page.waitForTimeout(450);
  await page.locator('.kanji-modal button.kanji-part-chip').first().click();
  await page.waitForTimeout(600);
  await page.keyboard.press('Alt+ArrowLeft');
  await page.waitForTimeout(500);
  await page.keyboard.press('Alt+ArrowLeft');
  await page.waitForSelector('.kanji-modal', { state: 'detached', timeout: 5000 });
  await page.waitForTimeout(350);
  if ((await page.locator('.library-modal').count()) !== 1) throw new Error('Kanji back at root closed the library too');
  if ((await selectedTab()) !== 'Study') throw new Error('Library left Study view after nested kanji history');
  log('Nested kanji sheet history: OK');

  // Library view history: Study → Details → Study → Details → close.
  await page.keyboard.press('Alt+ArrowLeft');
  if ((await selectedTab()) !== 'Details') throw new Error('Alt+Left did not go from Study to Details');
  await page.keyboard.press('Alt+ArrowRight');
  if ((await selectedTab()) !== 'Study') throw new Error('Alt+Right did not return to Study');
  await page.keyboard.press('Alt+ArrowLeft');
  if ((await selectedTab()) !== 'Details') throw new Error('Alt+Left did not return to Details');
  await page.keyboard.press('Backspace');
  await page.waitForSelector('.library-modal', { state: 'detached', timeout: 5000 });
  log('Library view history and root Backspace: OK');
  await page.waitForTimeout(350);

  // 4) Settings: tab history, input/recording safety, root Backspace.
  await page.getByRole('button', { name: 'Open settings' }).click();
  await page.waitForSelector('.settings-modal', { timeout: 8000 });
  await page.waitForTimeout(350);
  const activeSettingsTab = async () =>
    (await page.locator('.settings-nav-item.is-active').innerText()).replace(/\s+/g, ' ').trim();

  const keyInput = page.locator('#ai-key');
  if ((await keyInput.count()) > 0) {
    await keyInput.fill('abc');
    await page.keyboard.press('Backspace');
    if ((await keyInput.inputValue()) !== 'ab') throw new Error('Backspace did not edit the API key field');
    if ((await page.locator('.settings-modal').count()) !== 1) throw new Error('Backspace in API key closed settings');
    await keyInput.fill('');
  }

  await page.getByRole('button', { name: 'Voice', exact: true }).click();
  await page.getByRole('button', { name: 'Reading', exact: true }).click();
  await page.keyboard.press('Alt+ArrowLeft');
  if ((await activeSettingsTab()) !== 'Voice') throw new Error('Settings Alt+Left to Voice failed');
  await page.keyboard.press('Alt+ArrowLeft');
  if ((await activeSettingsTab()) !== 'Sensei') throw new Error('Settings Alt+Left to Sensei failed');
  await page.keyboard.press('Alt+ArrowRight');
  if ((await activeSettingsTab()) !== 'Voice') throw new Error('Settings Alt+Right to Voice failed');
  await page.keyboard.press('Alt+ArrowRight');
  if ((await activeSettingsTab()) !== 'Reading') throw new Error('Settings Alt+Right to Reading failed');
  await page.keyboard.press('Alt+ArrowLeft');
  await page.keyboard.press('Alt+ArrowLeft');
  if ((await activeSettingsTab()) !== 'Sensei') throw new Error('Settings back to root failed');
  await page.keyboard.press('Backspace');
  await page.waitForSelector('.settings-modal', { state: 'detached', timeout: 5000 });
  log('Settings tab history and root Backspace: OK');
  await page.waitForTimeout(350);

  // Reopen: history starts fresh; recording a hotkey suppresses navigation keys.
  await page.getByRole('button', { name: 'Open settings' }).click();
  await page.waitForSelector('.settings-modal', { timeout: 8000 });
  await page.getByRole('button', { name: /Capture & OCR/i }).click();
  await page.waitForSelector('.settings-tab', { timeout: 5000 });
  await page.getByRole('button', { name: 'Change shortcut' }).click();
  await page.waitForSelector('.capture-card.is-recording', { timeout: 5000 });
  await page.keyboard.press('Backspace');
  await page.waitForTimeout(400);
  if ((await page.locator('.settings-modal').count()) !== 1) {
    throw new Error('Backspace during hotkey recording escaped the settings menu');
  }
  if ((await page.locator('.capture-card.is-recording').count()) !== 1) {
    throw new Error('Backspace during hotkey recording should be handled by the recorder, not navigation');
  }
  await page.keyboard.press('Escape');
  await page.waitForSelector('.capture-card.is-recording', { state: 'detached', timeout: 5000 });
  if ((await page.locator('.settings-modal').count()) !== 1) throw new Error('Cancelling recording closed settings');
  await page.keyboard.press('Escape');
  await page.waitForSelector('.settings-modal', { state: 'detached', timeout: 5000 });
  log('Shortcut recorder suppresses navigation keys: OK');

  if (errors.length) throw new Error('Page errors: ' + errors.join(' | '));
  log('NAV_OK');
} finally {
  await app.close().catch(() => undefined);
}
