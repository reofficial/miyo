// Word-card readability E2E: default larger cards, drag-to-resize with typography
// scaling, persistence, keyboard control, double-click reset, padding for the
// grip, settings presets and restart persistence. Requires the mock AI server.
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
const profileDir = path.join(root, '.scratch', 'test-profile-card-size');
fs.rmSync(profileDir, { recursive: true, force: true });
const env = { ...process.env };
delete env.ELECTRON_RUN_AS_NODE;
delete env.ELECTRON_ENABLE_LOGGING;

const log = (...args) => console.log(...args);
let app;
let page;
const errors = [];

async function launch() {
  app = await electron.launch({
    executablePath: electronPath,
    args: ['.', '--user-data-dir=' + profileDir],
    cwd: root,
    env,
  });
  page = await app.firstWindow();
  page.setDefaultTimeout(15000);
  page.on('pageerror', (err) => {
    errors.push(err.message);
    console.log('[pageerror]', err.message);
  });
  page.on('console', (msg) => {
    if (msg.type() === 'error') console.log('[console.error]', msg.text());
  });
}

async function openSample({ configure = false } = {}) {
  await page.waitForSelector('.welcome', { timeout: 30000 });
  await page.waitForTimeout(400);
  if (configure) {
    await page.evaluate(async () => {
      await window.miyo.updateSettings({ baseUrl: 'http://127.0.0.1:8787', model: 'deepseek-chat' });
      await window.miyo.setApiKey('sk-mock-key');
    });
    await page.waitForSelector('.status-chip.is-on', { timeout: 5000 });
  }
  await page.getByRole('button', { name: /Try a sample passage/i }).click();
  await page.waitForSelector('.reader-split', { timeout: 15000 });
  await page.waitForSelector('.overview-content .translation-card', { timeout: 15000 });
  await page.waitForTimeout(650);
  await page.mouse.move(6, 6);
  await page.waitForTimeout(300);
}

async function hoverWord(text) {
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
  await page.waitForTimeout(350);
}

async function readCard() {
  return page.evaluate(() => {
    const card = document.querySelector('.hover-card');
    if (!card) return null;
    const cs = getComputedStyle(card);
    const rect = card.getBoundingClientRect();
    const usage = card.querySelector('.study-usage > p');
    const mnemonic = card.querySelector('.mnemonic-card p');
    const word = card.querySelector('.hc-word');
    return {
      width: Math.round(rect.width),
      left: Math.round(rect.left),
      right: Math.round(rect.right),
      top: Math.round(rect.top),
      bottom: Math.round(rect.bottom),
      height: Math.round(rect.height),
      attrWidth: card.getAttribute('data-card-width'),
      scale: Number(cs.getPropertyValue('--hc-scale')),
      maxHeight: cs.maxHeight,
      usageFont: usage ? parseFloat(getComputedStyle(usage).fontSize) : null,
      mnemonicFont: mnemonic ? parseFloat(getComputedStyle(mnemonic).fontSize) : null,
      wordFont: word ? parseFloat(getComputedStyle(word).fontSize) : null,
      pinned: card.classList.contains('is-pinned'),
      prefs: JSON.parse(localStorage.getItem('miyo.prefs.v1') || '{}'),
      viewport: { w: window.innerWidth, h: window.innerHeight },
      docOverflow: document.documentElement.scrollWidth > window.innerWidth + 1,
    };
  });
}

async function dragGrip(dx, { screenshot } = {}) {
  const grip = page.locator('.hover-card .hc-resize');
  const box = await grip.boundingBox();
  if (!box) throw new Error('Resize grip missing');
  const sx = box.x + box.width / 2;
  const sy = box.y + box.height / 2;
  await page.mouse.move(sx, sy);
  await page.mouse.down();
  await page.mouse.move(sx + dx, sy, { steps: 10 });
  await page.waitForTimeout(220);
  if (screenshot) {
    const badge = (await page.locator('.hover-card .hc-resize-badge').count()) === 1;
    if (!badge) throw new Error('Resize badge did not appear while dragging');
    await page.screenshot({ path: path.join(outDir, screenshot) });
  }
  await page.mouse.up();
  await page.waitForTimeout(400);
}

async function closeCard() {
  await page.locator('.hover-card .hc-close').click();
  await page.waitForSelector('.hover-card', { state: 'detached', timeout: 5000 });
  await page.waitForTimeout(300);
}

try {
  await launch();
  await openSample({ configure: true });

  // 1) Default card is larger and its text is bigger than the old 388px/10.8px card.
  await hoverWord('推し');
  const initial = await readCard();
  log('Default card:', JSON.stringify(initial));
  if (Math.abs(initial.width - 440) > 2) throw new Error('Default card width should be 440, got ' + initial.width);
  if (Math.abs(initial.attrWidth - 440) > 0) throw new Error('data-card-width should be 440');
  if (!(initial.scale > 1.12 && initial.scale < 1.15)) throw new Error('Unexpected default scale: ' + initial.scale);
  if (!(initial.wordFont > 32)) throw new Error('Default word typography is still too small: ' + initial.wordFont);
  if (!(initial.prefs.cardWidth === undefined || initial.prefs.cardWidth === 440)) {
    throw new Error('Unexpected stored cardWidth on a fresh profile: ' + initial.prefs.cardWidth);
  }
  await page.screenshot({ path: path.join(outDir, 'cardsize-01-default.png') });

  // 2) Dragging the grip pins a transient card, widens it and scales its text.
  await dragGrip(100, { screenshot: 'cardsize-02-dragging.png' });
  const resized = await readCard();
  log('After +100 drag:', JSON.stringify(resized));
  if (!resized.pinned) throw new Error('Resizing a transient card should pin it so it stays open');
  if (!(resized.width >= 534 && resized.width <= 546)) throw new Error('Drag did not resize to ~540: ' + resized.width);
  if (!(resized.wordFont > initial.wordFont * 1.15)) {
    throw new Error(`Typography did not scale with width: ${initial.wordFont} -> ${resized.wordFont}`);
  }
  if (resized.prefs.cardWidth !== resized.width) throw new Error('Resized width did not persist to prefs');
  if (resized.docOverflow) throw new Error('Card caused horizontal page overflow');

  // 3) Persists across close/reopen; double-click resets to default.
  await closeCard();
  await hoverWord('推し');
  const reopened = await readCard();
  log('Reopened:', JSON.stringify({ width: reopened.width, scale: reopened.scale, pinned: reopened.pinned }));
  if (reopened.width !== resized.width) throw new Error('Card width did not persist after reopen');
  await page.locator('.hover-card .hc-resize').dblclick();
  await page.waitForTimeout(400);
  const reset = await readCard();
  if (Math.abs(reset.width - 440) > 2) throw new Error('Double-click did not reset card width: ' + reset.width);
  if (reset.prefs.cardWidth !== 440) throw new Error('Reset did not persist prefs');
  log('Double-click reset: OK');

  // 4) Study sheet typography at default, then enlarged.
  await page.locator('.hover-card .hc-recall-trigger').click();
  await page.waitForSelector('.hover-card .study-usage', { timeout: 12000 });
  await page.waitForSelector('.hover-card .study-mnemonics .mnemonic-card', { timeout: 12000 });
  await page.waitForTimeout(300);
  const studyDefault = await readCard();
  log('Study @ default:', JSON.stringify({ usageFont: studyDefault.usageFont, mnemonicFont: studyDefault.mnemonicFont }));
  if (!(studyDefault.usageFont >= 11.8)) throw new Error('Study usage font too small: ' + studyDefault.usageFont);
  if (!(studyDefault.mnemonicFont >= 12)) throw new Error('Mnemonic font too small: ' + studyDefault.mnemonicFont);
  await page.screenshot({ path: path.join(outDir, 'cardsize-03-study-default.png') });

  await dragGrip(120, { screenshot: 'cardsize-04-study-large.png' });
  const studyLarge = await readCard();
  log('Study @ large:', JSON.stringify({ width: studyLarge.width, usageFont: studyLarge.usageFont, mnemonicFont: studyLarge.mnemonicFont }));
  if (studyLarge.width < 550) throw new Error('Study card did not resize enough: ' + studyLarge.width);
  if (!(studyLarge.usageFont > studyDefault.usageFont * 1.2)) {
    throw new Error(`Study font did not scale: ${studyDefault.usageFont} -> ${studyLarge.usageFont}`);
  }
  if (!(studyLarge.mnemonicFont > studyDefault.mnemonicFont * 1.2)) {
    throw new Error(`Mnemonic font did not scale: ${studyDefault.mnemonicFont} -> ${studyLarge.mnemonicFont}`);
  }
  if (studyLarge.right > studyLarge.viewport.w || studyLarge.left < 0) throw new Error('Card went off-screen after resize');

  // 5) Keyboard control on the grip: Home/End clamp; arrows step.
  const grip = page.locator('.hover-card .hc-resize');
  await grip.focus();
  await page.keyboard.press('Home');
  await page.waitForTimeout(300);
  const compact = await readCard();
  if (compact.width !== 360) throw new Error('Home should set minimum width 360, got ' + compact.width);
  await page.keyboard.press('End');
  await page.waitForTimeout(350);
  const maxCard = await readCard();
  if (maxCard.width !== 640) throw new Error('End should set maximum width 640, got ' + maxCard.width);
  if (maxCard.right > maxCard.viewport.w + 1 || maxCard.left < 0) throw new Error('Max-width card is off-screen');
  if (maxCard.docOverflow) throw new Error('Max-width card causes horizontal overflow');
  await page.keyboard.press('ArrowLeft');
  await page.waitForTimeout(300);
  const stepped = await readCard();
  if (stepped.width !== 620) throw new Error('ArrowLeft should step by 20px to 620, got ' + stepped.width);
  await page.screenshot({ path: path.join(outDir, 'cardsize-05-xl.png') });
  await grip.dblclick();
  await page.waitForTimeout(350);
  const resetAgain = await readCard();
  if (Math.abs(resetAgain.width - 440) > 2) throw new Error('Grip double-click reset failed');
  await closeCard();

  // 6) Settings → Reading exposes presets with the current size.
  await page.getByRole('button', { name: 'Open settings' }).click();
  await page.waitForSelector('.settings-modal');
  await page.getByRole('button', { name: 'Reading', exact: true }).click();
  await page.waitForTimeout(350);
  const row = page.locator('.setting-row', { hasText: 'Word card size' });
  const rowText = (await row.innerText()).replace(/\n+/g, ' | ');
  log('Settings row:', rowText);
  if (!/440 px \(113%\)/.test(rowText)) throw new Error('Settings row does not show current 440px/113%: ' + rowText);
  if (!/Compact/.test(rowText) || !/Comfortable/.test(rowText) || !/Large/.test(rowText) || !/XL/.test(rowText)) {
    throw new Error('Card-size presets missing');
  }
  await page.screenshot({ path: path.join(outDir, 'cardsize-06-settings.png') });
  await row.getByRole('button', { name: /Large word card/ }).click();
  await page.waitForTimeout(300);
  const afterPreset = await page.evaluate(() => JSON.parse(localStorage.getItem('miyo.prefs.v1') || '{}'));
  if (afterPreset.cardWidth !== 520) throw new Error('Large preset did not persist 520: ' + afterPreset.cardWidth);
  await page.keyboard.press('Escape');
  await page.waitForSelector('.settings-modal', { state: 'detached', timeout: 5000 });
  await page.waitForTimeout(350);

  // 7) Chosen preset applies to the next card and survives an app restart.
  await hoverWord('推し');
  const presetCard = await readCard();
  if (presetCard.width !== 520) throw new Error('Preset width not applied to card: ' + presetCard.width);
  await page.screenshot({ path: path.join(outDir, 'cardsize-07-preset-large.png') });
  await app.close().catch(() => undefined);
  app = null;
  await launch();
  await openSample();
  await hoverWord('推し');
  const afterRestart = await readCard();
  log('After restart:', JSON.stringify({ width: afterRestart.width, scale: afterRestart.scale, prefs: afterRestart.prefs.cardWidth }));
  if (afterRestart.width !== 520) throw new Error('Card width did not survive restart: ' + afterRestart.width);
  if (afterRestart.prefs.cardWidth !== 520) throw new Error('Prefs width did not survive restart');

  // Reset through Settings to leave the profile tidy and verify presets work again.
  await closeCard();
  await page.getByRole('button', { name: 'Open settings' }).click();
  await page.waitForSelector('.settings-modal');
  await page.getByRole('button', { name: 'Reading', exact: true }).click();
  await page.waitForTimeout(300);
  const row2 = page.locator('.setting-row', { hasText: 'Word card size' });
  await row2.getByRole('button', { name: /Comfortable word card/ }).click();
  await page.waitForTimeout(250);
  const finalPrefs = await page.evaluate(() => JSON.parse(localStorage.getItem('miyo.prefs.v1') || '{}'));
  if (finalPrefs.cardWidth !== 440) throw new Error('Comfortable preset did not reset to 440');
  const finalRow = (await row2.innerText()).replace(/\n+/g, ' | ');
  if (!/440 px \(113%\)/.test(finalRow)) throw new Error('Settings row did not update after preset: ' + finalRow);
  log('Settings reset to Comfortable: OK');

  if (errors.length) throw new Error('Page errors: ' + errors.join(' | '));
  log('CARD_SIZE_OK');
} finally {
  await app?.close().catch(() => undefined);
}
