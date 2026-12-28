// Kanji-sheet "How to recall" E2E: context-free AI mnemonics + reading tip for
// one kanji, own notes (with and without an AI key), persistence, Backspace
// closing the recall before leaving the kanji sheet, and reset on part navigation.
// Requires the mock AI server: `node scripts/mock-ai.mjs` (port 8787).
import { _electron as electron } from 'playwright-core';
import { createRequire } from 'node:module';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const electronPath = require('electron');
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const packagedExe = process.env.MIYO_E2E_EXE ? path.resolve(root, process.env.MIYO_E2E_EXE) : null;
const outDir = path.join(root, '.scratch', 'e2e');
fs.mkdirSync(outDir, { recursive: true });
const profileDir = path.join(root, '.scratch', 'test-profile-kanji-recall');
fs.rmSync(profileDir, { recursive: true, force: true });
const env = { ...process.env };
delete env.ELECTRON_RUN_AS_NODE;
delete env.ELECTRON_ENABLE_LOGGING;

const app = await electron.launch({
  executablePath: packagedExe || electronPath,
  args: packagedExe ? ['--user-data-dir=' + profileDir] : ['.', '--user-data-dir=' + profileDir],
  cwd: root,
  env,
});
let page;
const log = (...args) => console.log(...args);
const fatal = (message) => {
  throw new Error(message);
};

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

  // Start without an AI key, using a pasted passage that contains 時.
  await page.getByRole('button', { name: /Paste text/i }).click();
  await page.waitForSelector('.text-modal');
  await page.locator('#text-input-area').fill('時間を大切にしよう。時々、散歩する。');
  await page.locator('#text-input-area').press('Control+Enter');
  await page.waitForSelector('.reader-split', { timeout: 15000 });
  await page.waitForTimeout(900);
  const engine = await page.locator('.reading-pane').getAttribute('data-ocr-engine').catch(() => null);
  log('Reading source:', await page.locator('.reading-source').innerText(), '| engine:', engine);

  const hoverTime = async () => {
    await page.mouse.move(6, 6);
    await page.waitForTimeout(350);
    const token = page.locator('.token', { hasText: /^時間$/ }).first();
    await token.scrollIntoViewIfNeeded();
    const box = await token.boundingBox();
    if (!box) fatal('No 時間 token to hover');
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    for (let i = 0; i < 4; i += 1) {
      if ((await page.locator('.hover-card.is-ready').count()) > 0) break;
      await page.waitForTimeout(650);
    }
    await page.waitForSelector('.hover-card.is-ready', { timeout: 7000 });
    await page.waitForTimeout(250);
  };

  const openKanjiSheet = async () => {
    const existing = page.locator('.hover-card.is-ready');
    if ((await existing.count()) > 0) {
      const word = await existing.locator('.hc-word').innerText().catch(() => '');
      if (!word.includes('時間')) {
        await page.keyboard.press('Escape');
        await page.waitForTimeout(300);
      }
    }
    if ((await page.locator('.hover-card.is-ready').count()) === 0) await hoverTime();
    const link = page.locator('.hover-card .hc-word .hc-kanji-link', { hasText: '時' }).first();
    await link.waitFor({ timeout: 7000 });
    await link.click();
    await page.waitForSelector('.kanji-modal .kanji-grid', { timeout: 12000 });
    await page.waitForTimeout(450);
  };

  const modal = page.locator('.kanji-modal');
  const ownText = 'Temple bells mark the hour: sun above, time below.';

  // 1) No AI key: the trigger is present, the panel offers local notes + CTA,
  //    and no AI content is requested or displayed.
  await openKanjiSheet();
  const trigger = modal.locator('.kanji-recall-trigger');
  await trigger.waitFor({ timeout: 5000 });
  if ((await modal.locator('.kanji-recall-body').count()) !== 0) fatal('Kanji recall should start collapsed');
  if ((await trigger.getAttribute('aria-expanded')) !== 'false') fatal('Kanji recall trigger should be collapsed');
  await modal.locator('.kanji-body').evaluate((el) => {
    el.scrollTop = 0;
  });
  await page.waitForTimeout(200);
  await page.screenshot({ path: path.join(outDir, 'kanji-recall-00-closed.png') });
  const triggerText = (await trigger.innerText()).replace(/\n+/g, ' | ');
  log('Kanji trigger:', triggerText);
  if (!/How to recall/i.test(triggerText)) fatal('Kanji recall trigger title missing');
  if (!/mnemonic/i.test(triggerText) || !/時/.test(triggerText)) fatal('Kanji recall trigger should describe mnemonics for 時');
  await trigger.click();
  await page.waitForSelector('.kanji-modal .kanji-recall-body', { timeout: 5000 });
  await page.waitForSelector('.kanji-modal .kanji-recall .study-cta', { timeout: 5000 });
  const noKeyBody = (await modal.locator('.kanji-recall-body').innerText()).replace(/\n+/g, ' | ');
  log('No-key kanji recall:', noKeyBody.slice(0, 380));
  if ((await modal.locator('.kanji-recall .study-mnemonics .mnemonic-card').count()) !== 0) {
    fatal('AI mnemonics shown without a key');
  }
  if ((await modal.locator('.kanji-recall .study-usage').count()) !== 0) fatal('AI usage shown without a key');
  if (!/Add an AI key/i.test(noKeyBody)) fatal('Kanji recall CTA missing without a key');
  if (!/built from this kanji, not a passage/i.test(noKeyBody)) fatal('Kanji recall CTA should be standalone');
  if ((await modal.locator('.kanji-recall .study-examples').count()) !== 0) fatal('Examples should not be shown for a kanji');

  await modal.locator('.kanji-recall .study-add-note').click();
  await modal.locator('.kanji-recall .study-note-input').fill(ownText);
  await modal.locator('.kanji-recall .study-note-actions .btn-primary').click();
  await page.waitForSelector('.kanji-modal .kanji-recall .mnemonic-card.is-own', { timeout: 5000 });
  const ownNoKey = (await modal.locator('.kanji-recall .mnemonic-card.is-own').innerText()).replace(/\n+/g, ' | ');
  log('No-key own mnemonic:', ownNoKey);
  if (!ownNoKey.includes(ownText)) fatal('Own kanji mnemonic did not save');
  const stored = await page.evaluate(() =>
    JSON.parse(window.localStorage.getItem('miyo-study-notes-v1') || '{}')['kanji::時'],
  );
  if (!Array.isArray(stored) || !stored.includes(ownText)) fatal('Own kanji note was not stored under its own kanji key');
  await page.screenshot({ path: path.join(outDir, 'kanji-recall-01-no-key.png') });

  // The CTA opens Settings → Sensei over the sheet and returns to it.
  await modal.locator('.kanji-recall .study-cta .link-btn').click();
  await page.waitForSelector('.settings-modal', { timeout: 8000 });
  await page.waitForTimeout(400);
  const settingsTab = (await page.locator('.settings-nav-item.is-active').innerText()).trim();
  log('Kanji CTA opened settings tab:', settingsTab);
  if (!/Sensei/i.test(settingsTab)) fatal('Kanji recall CTA did not open Sensei settings');
  await page.screenshot({ path: path.join(outDir, 'kanji-recall-01b-settings.png') });
  await page.keyboard.press('Escape');
  await page.waitForSelector('.settings-modal', { state: 'detached', timeout: 5000 });
  await page.waitForTimeout(400);
  if ((await modal.count()) !== 1) fatal('Kanji sheet was lost after closing Settings');
  if ((await modal.locator('.kanji-recall-body').count()) !== 1) fatal('Kanji recall should remain open after closing Settings');
  if (!(await modal.locator('.kanji-recall .mnemonic-card.is-own').count())) fatal('Own kanji note lost after Settings');

  // Backspace closes the recall panel first and leaves the kanji sheet open.
  await page.keyboard.press('Backspace');
  await page.waitForSelector('.kanji-modal .kanji-recall-body', { state: 'detached', timeout: 4000 });
  if ((await modal.count()) !== 1) fatal('Backspace closed the whole kanji sheet instead of the recall panel');
  if ((await trigger.getAttribute('aria-expanded')) !== 'false') fatal('Recall trigger should be collapsed after Backspace');
  log('Backspace closed recall first; kanji sheet still open.');

  // 2) Add the mock AI key: opening recall again loads the standalone kanji
  //    entry; the own note persists beside it.
  await page.evaluate(async () => {
    await window.miyo.updateSettings({ baseUrl: 'http://127.0.0.1:8787', model: 'deepseek-chat' });
    await window.miyo.setApiKey('sk-mock-key');
  });
  await page.waitForTimeout(800);
  await trigger.click();
  await page.waitForSelector('.kanji-modal .kanji-recall .study-usage', { timeout: 12000 });
  await page.waitForSelector('.kanji-modal .kanji-recall .study-mnemonics .mnemonic-card:not(.is-own)', {
    timeout: 12000,
  });
  await page.waitForSelector('.kanji-modal .kanji-recall .mnemonic-card.is-own', { timeout: 5000 });
  await page.waitForTimeout(350);
  const aiBody = (await modal.locator('.kanji-recall-body').innerText()).replace(/\n+/g, ' | ');
  log('Kanji recall with AI:', aiBody.slice(0, 680));
  const usage = (await modal.locator('.kanji-recall .study-usage').innerText()).replace(/\n+/g, ' | ');
  if (!/Reading & usage/i.test(usage)) fatal('Kanji usage should be labelled Reading & usage');
  if (!/On its own, 時 is usually read とき/i.test(usage)) fatal('Kanji reading tip missing: ' + usage);
  const aiCards = await modal.locator('.kanji-recall .study-mnemonics > .mnemonic-card:not(.is-own)').count();
  const ownCards = await modal.locator('.kanji-recall .study-mnemonics > .mnemonic-card.is-own').count();
  log('Kanji recall cards:', { aiCards, ownCards });
  if (aiCards < 3) fatal(`Expected three kanji mnemonic angles, got ${aiCards}`);
  if (ownCards !== 1) fatal('Own kanji mnemonic should persist beside the AI entry');
  for (const phrase of ['sun over the temple', 'tock', 'temple bell']) {
    if (!aiBody.includes(phrase)) fatal(`Missing kanji mnemonic phrase ${JSON.stringify(phrase)}`);
  }
  if (!aiBody.includes(ownText)) fatal('Own mnemonic missing after AI load');
  if ((await modal.locator('.kanji-recall .study-examples').count()) !== 0) fatal('Kanji recall should not duplicate example words');
  if ((await modal.locator('.kanji-recall .study-related').count()) !== 0) fatal('Kanji recall should not duplicate related words');
  if ((await modal.locator('.kanji-recall .recall-kanji').count()) !== 0) fatal('Kanji recall should not repeat the kanji parts block');
  const foot = (await modal.locator('.kanji-recall .study-foot').innerText()).replace(/\n+/g, ' | ');
  if (!/Built from this kanji/i.test(foot) || !/not from a passage/i.test(foot)) fatal('Kanji recall footer should be standalone');
  if (/this sentence|the sentence|this passage|the passage|reading context|scene from/i.test([usage, aiBody].join(' '))) {
    fatal('Kanji recall depends on reading context: ' + aiBody.slice(0, 300));
  }
  await modal.locator('.kanji-body').evaluate((body) => {
    const triggerEl = body.querySelector('.kanji-recall-trigger');
    if (!triggerEl) return;
    const bodyRect = body.getBoundingClientRect();
    const triggerRect = triggerEl.getBoundingClientRect();
    body.scrollTop += triggerRect.top - bodyRect.top - 10;
  });
  await page.waitForTimeout(250);
  await page.screenshot({ path: path.join(outDir, 'kanji-recall-02-with-ai.png') });

  // Regenerate keeps the entry visible and returns the mock entry again.
  await modal.locator('.kanji-recall .study-regen').click();
  await page.waitForTimeout(900);
  await page.waitForSelector('.kanji-modal .kanji-recall .study-usage', { timeout: 8000 });
  if (!/On its own, 時 is usually read とき/i.test(await modal.locator('.kanji-recall .study-usage').innerText())) {
    fatal('Kanji recall did not survive Regenerate');
  }

  // 3) Part navigation closes recall and starts collapsed for the part; Back
  //    returns to 時 with recall still collapsed.
  const partChip = modal.locator('button.kanji-part-chip').first();
  await partChip.click();
  await page.waitForTimeout(800);
  if ((await modal.locator('.kanji-recall-body').count()) !== 0) fatal('Part navigation should close kanji recall');
  if ((await trigger.getAttribute('aria-expanded')) !== 'false') fatal('Part navigation should reset recall trigger');
  const partModalText = (await modal.innerText()).replace(/\n+/g, ' | ');
  log('After part navigation:', partModalText.slice(0, 140));
  if (!/step 2 of 2/i.test(partModalText)) fatal('Kanji part navigation did not open a part history entry');
  await page.keyboard.press('Backspace');
  await page.waitForTimeout(700);
  const backText = (await modal.innerText()).replace(/\n+/g, ' | ');
  if (!/時/.test(backText)) fatal('Backspace did not return to 時');
  if ((await modal.locator('.kanji-recall-body').count()) !== 0) fatal('Recall should stay closed after going back');

  // Back at the root: first Backspace closes recall if open, then the sheet.
  await trigger.click();
  await page.waitForSelector('.kanji-modal .kanji-recall .study-usage', { timeout: 8000 });
  await page.keyboard.press('Backspace');
  await page.waitForSelector('.kanji-modal .kanji-recall-body', { state: 'detached', timeout: 4000 });
  if ((await modal.count()) !== 1) fatal('First Backspace should only close recall');
  await page.keyboard.press('Backspace');
  await page.waitForSelector('.kanji-modal', { state: 'detached', timeout: 5000 });
  await page.waitForTimeout(300);

  // 4) Reopen the sheet once more: the own note and AI entry come back.
  await openKanjiSheet();
  await modal.locator('.kanji-recall-trigger').click();
  await page.waitForSelector('.kanji-modal .kanji-recall .mnemonic-card.is-own', { timeout: 8000 });
  await page.waitForSelector('.kanji-modal .kanji-recall .study-usage', { timeout: 8000 });
  const reopenedOwn = await modal.locator('.kanji-recall .mnemonic-card.is-own').innerText();
  if (!reopenedOwn.includes(ownText)) fatal('Own kanji mnemonic did not persist after reopening');
  log('Own kanji mnemonic persisted on reopen.');

  // 5) Library → Study opens the same kanji sheet with recall over the Library.
  await page.keyboard.press('Escape');
  await page.waitForSelector('.kanji-modal', { state: 'detached', timeout: 5000 });
  if ((await page.locator('.hover-card.is-ready').count()) === 0) await hoverTime();
  await page.waitForSelector('.hover-card .hc-save-btn:not([disabled])', { timeout: 10000 });
  await page.locator('.hover-card .hc-save-btn').click();
  await page.waitForTimeout(300);
  await page.locator('.hover-card .hc-close').click();
  await page.waitForTimeout(350);
  await page.getByRole('button', { name: 'Open your vocabulary library' }).click();
  await page.waitForSelector('.library-modal', { timeout: 8000 });
  await page.waitForSelector('.library-item', { timeout: 5000 });
  await page.locator('.library-view-tab', { hasText: 'Study' }).click();
  await page.waitForSelector('.library-study .study-usage', { timeout: 12000 });
  await page.locator('.library-study .recall-kanji-char').first().click();
  await page.waitForSelector('.kanji-modal .kanji-grid', { timeout: 10000 });
  await page.locator('.kanji-modal .kanji-recall-trigger').click();
  await page.waitForSelector('.kanji-modal .kanji-recall .study-usage', { timeout: 12000 });
  await page.waitForSelector('.kanji-modal .kanji-recall .mnemonic-card.is-own', { timeout: 5000 });
  if (!/Reading & usage/i.test(await page.locator('.kanji-modal .kanji-recall .study-usage').innerText())) {
    fatal('Library kanji recall is missing the reading tip');
  }
  await page.screenshot({ path: path.join(outDir, 'kanji-recall-03-library.png') });
  await page.keyboard.press('Backspace');
  await page.waitForSelector('.kanji-modal .kanji-recall-body', { state: 'detached', timeout: 4000 });
  await page.keyboard.press('Backspace');
  await page.waitForSelector('.kanji-modal', { state: 'detached', timeout: 5000 });
  if ((await page.locator('.library-modal').count()) !== 1) fatal('Library closed with the nested kanji sheet');
  log('Library → Study kanji recall OK.');
  await page.keyboard.press('Escape');
  await page.waitForSelector('.library-modal', { state: 'detached', timeout: 5000 });
  await page.waitForTimeout(350);
  await openKanjiSheet();
  await modal.locator('.kanji-recall-trigger').click();
  await page.waitForSelector('.kanji-modal .kanji-recall .mnemonic-card.is-own', { timeout: 8000 });
  await page.waitForSelector('.kanji-modal .kanji-recall .study-usage', { timeout: 8000 });
  await page.waitForTimeout(250);

  // Optional cleanup: deleting the own note removes it from localStorage.
  await modal.locator('.kanji-recall .mnemonic-delete').first().click();
  await page.waitForTimeout(300);
  if ((await modal.locator('.kanji-recall .mnemonic-card.is-own').count()) !== 0) fatal('Own kanji note did not delete');
  const afterDelete = await page.evaluate(() =>
    JSON.parse(window.localStorage.getItem('miyo-study-notes-v1') || '{}')['kanji::時'],
  );
  if (Array.isArray(afterDelete) && afterDelete.length) fatal('Kanji note store not cleaned after delete');

  if (errors.length) fatal('Page errors: ' + errors.join(' | '));
  log('KANJI_RECALL_OK');
} catch (error) {
  console.error('Kanji recall E2E failed:', error);
  process.exitCode = 1;
} finally {
  await app.close().catch(() => undefined);
}
