import { _electron as electron } from 'playwright-core';
import { createRequire } from 'node:module';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';

// Hover-card timing / scrolling UX test. Requires the mock AI server
// (scripts/mock-ai.mjs) for the word-by-word section.
// Wheel scrolling is eased (lib/smoothScroll.ts), so tests wait for the glide
// to settle before measuring instead of assuming an instant scrollTop jump.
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

  // Jisho can briefly rate-limit during the burst of prefetch lookups. Wait for
  // the card's dictionary section to settle, using the card's Retry button if
  // the first attempt fails, so the tall/short card checks are deterministic.
  const waitForCardDictionary = async (timeoutMs = 15000) => {
    const deadline = Date.now() + timeoutMs;
    let retries = 0;
    while (Date.now() < deadline) {
      if ((await page.locator('.hover-card .hc-senses').count()) > 0) return;
      if ((await page.locator('.hover-card .hc-dict-error').count()) > 0) {
        if (retries >= 2) {
          const message = (await page.locator('.hover-card .hc-dict-error').innerText()).replace(/\n+/g, ' | ');
          throw new Error('Jisho dictionary lookup failed: ' + message);
        }
        retries++;
        const retry = page.locator('.hover-card .hc-dict-error button');
        if ((await retry.count()) > 0) {
          await retry.click().catch(() => undefined);
          await page.waitForTimeout(1600);
          continue;
        }
      }
      await page.waitForTimeout(250);
    }
    throw new Error('Timed out waiting for the hover-card dictionary');
  };

  // Smooth wheel scrolling settles ~250-350 ms after the last tick; poll until
  // the container stops moving so assertions never race the easing animation.
  const waitForScrollSettle = async (locator, { timeout = 1800, stableFor = 140 } = {}) => {
    const deadline = Date.now() + timeout;
    let last = null;
    let lastChange = Date.now();
    while (Date.now() < deadline) {
      const top = await locator.evaluate((el) => el.scrollTop);
      if (last === null || Math.abs(top - last) > 0.25) {
        last = top;
        lastChange = Date.now();
      } else if (Date.now() - lastChange >= stableFor) {
        return top;
      }
      await page.waitForTimeout(40);
    }
    throw new Error(`Scroll did not settle within ${timeout} ms`);
  };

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

  // 1b. A tall hover card (推し has a long dictionary entry) must scroll its own
  //     body instead of dismissing. It stays open at the top/bottom edges and
  //     doesn't scroll the panel behind it.
  await page.mouse.move(6, 6);
  await page.waitForTimeout(300);
  await oshi.hover();
  await page.waitForSelector('.hover-card.is-ready', { timeout: 3000 });
  await waitForCardDictionary();
  await page.waitForTimeout(350);
  if ((await page.locator('.hover-card.is-pinned').count()) !== 0) throw new Error('Long-card check unexpectedly pinned');
  const longBody = page.locator('.hover-card .hc-body');
  const longBefore = await longBody.evaluate((el) => ({
    scrollTop: el.scrollTop,
    scrollHeight: el.scrollHeight,
    clientHeight: el.clientHeight,
  }));
  if (longBefore.scrollHeight <= longBefore.clientHeight + 10) {
    throw new Error('Expected the 推し hover card to overflow and be scrollable');
  }
  const senseiLongBefore = await page.locator('.sensei-scroll').evaluate((el) => el.scrollTop);
  const longBodyBox = await longBody.boundingBox();
  await page.mouse.move(longBodyBox.x + longBodyBox.width / 2, longBodyBox.y + Math.min(90, longBodyBox.height / 2));
  await page.waitForTimeout(150);
  await page.mouse.wheel(0, 170);
  // The card must stay open while its body is gliding, not only after settling.
  await page.waitForTimeout(90);
  const longCardDuring = await page.locator('.hover-card.is-ready').count();
  if (longCardDuring !== 1) throw new Error('Scrollable hover card dismissed mid-glide');
  await waitForScrollSettle(longBody);
  await page.waitForTimeout(120);
  const longMid = await longBody.evaluate((el) => ({ scrollTop: el.scrollTop, scrollHeight: el.scrollHeight, clientHeight: el.clientHeight }));
  const senseiLongMid = await page.locator('.sensei-scroll').evaluate((el) => el.scrollTop);
  const longCardCount = await page.locator('.hover-card.is-ready').count();
  console.log('Tall hover card wheel:', { before: longBefore, mid: longMid, sensei: { before: senseiLongBefore, mid: senseiLongMid }, card: longCardCount });
  if (longMid.scrollTop <= longBefore.scrollTop + 25) {
    throw new Error('Wheel over a scrollable hover card did not scroll the card body');
  }
  if (longCardCount !== 1) throw new Error('Scrollable hover card dismissed while scrolling its body');
  if (Math.abs(senseiLongMid - senseiLongBefore) > 2) {
    throw new Error('Wheel over a scrollable hover card scrolled the panel behind it');
  }

  // Scroll to the bottom, then keep scrolling: the card must stay open.
  await page.mouse.wheel(0, 2000);
  await waitForScrollSettle(longBody);
  await page.waitForTimeout(120);
  await page.mouse.wheel(0, 500);
  await waitForScrollSettle(longBody);
  await page.waitForTimeout(150);
  const longEnd = await longBody.evaluate((el) => ({ scrollTop: el.scrollTop, scrollHeight: el.scrollHeight, clientHeight: el.clientHeight }));
  const cardAtBottom = await page.locator('.hover-card.is-ready').count();
  console.log('Tall hover card at bottom:', { end: longEnd, card: cardAtBottom });
  if (longEnd.scrollTop + longEnd.clientHeight < longEnd.scrollHeight - 2) {
    throw new Error('Wheel did not reach the bottom of the hover card body');
  }
  if (cardAtBottom !== 1) throw new Error('Hover card dismissed at the bottom scroll edge');

  // Scrolling back up still works and still keeps the card open.
  await page.mouse.wheel(0, -160);
  await waitForScrollSettle(longBody);
  await page.waitForTimeout(120);
  const longUp = await longBody.evaluate((el) => el.scrollTop);
  const cardAfterUp = await page.locator('.hover-card.is-ready').count();
  console.log('Tall hover card after scrolling up:', { up: longUp, card: cardAfterUp });
  if (longUp >= longEnd.scrollTop - 10) throw new Error('Scrolling up inside the hover card did not work');
  if (cardAfterUp !== 1) throw new Error('Hover card dismissed while scrolling back up');

  await page.mouse.move(6, 6);
  await page.waitForTimeout(500);
  if ((await page.locator('.hover-card').count()) !== 0) throw new Error('Long hover card did not close after leaving');

  // 2. Clicking a word opens and pins its card immediately (not after the hover
  //    delay) and leaves Sensei's panel untouched.
  await page.mouse.move(6, 6);
  await page.waitForTimeout(300);
  const clickStart = Date.now();
  await oshi.click();
  await page.waitForSelector('.hover-card.is-ready.is-pinned', { timeout: 2000 });
  const clickElapsed = Date.now() - clickStart;
  console.log('Click-to-card:', { clickElapsed });
  if (clickElapsed > 350) throw new Error(`Click did not open the card immediately: ${clickElapsed} ms`);
  if ((await page.locator('.sentence-view').count()) !== 0) throw new Error('Clicking a word opened a sentence breakdown');
  if ((await page.locator('.overview-content').count()) !== 1) throw new Error('Clicking a word changed Sensei away from the overview');
  // Close the card and open sentence 2 from its row; step 3 needs the word-by-word list.
  await page.keyboard.press('Escape');
  await page.waitForTimeout(250);
  await page.locator('.sentence-row').nth(1).click();
  await page.waitForSelector('.wb-row', { timeout: 15000 });
  await page.waitForTimeout(700);

  // 3. Wheel over a short transient hover card (nothing to scroll internally)
  //    scrolls the word-by-word list behind it and dismisses the card.
  await page.keyboard.press('Escape');
  await page.waitForTimeout(350);
  await page.mouse.move(6, 6);
  await page.waitForTimeout(300);
  await page.locator('.sensei-scroll').evaluate((el) => { el.scrollTop = 0; });
  await page.waitForTimeout(200);
  // 新曲 has a compact card (nothing to scroll internally), so the wheel should
  // pass through to the word list behind it.
  const shortRow = page.locator('.wb-row').filter({ hasText: /^新曲/ }).first();
  await shortRow.scrollIntoViewIfNeeded();
  await page.waitForTimeout(250);
  await shortRow.hover();
  await page.waitForSelector('.hover-card.is-ready', { timeout: 3000 });
  await waitForCardDictionary();
  await page.waitForTimeout(250);
  if ((await page.locator('.hover-card.is-pinned').count()) !== 0) throw new Error('Hover card unexpectedly pinned');
  const shortBody = await page.locator('.hover-card .hc-body').evaluate((el) => ({
    scrollHeight: el.scrollHeight,
    clientHeight: el.clientHeight,
  }));
  if (shortBody.scrollHeight > shortBody.clientHeight + 1) {
    throw new Error('Expected 新曲 hover card to be short; pick another row for the pass-through test');
  }
  const cardBox = await page.locator('.hover-card').boundingBox();
  const beforeWheel = await page.locator('.sensei-scroll').evaluate((el) => ({ top: el.scrollTop, max: el.scrollHeight - el.clientHeight }));
  if (beforeWheel.max - beforeWheel.top < 80) {
    throw new Error('Sensei panel cannot scroll further; cannot test wheel forwarding');
  }
  await page.mouse.move(cardBox.x + cardBox.width / 2, cardBox.y + cardBox.height / 2);
  await page.waitForTimeout(150);
  if ((await page.locator('.hover-card.is-pinned').count()) !== 0) throw new Error('Transient card turned pinned while entering');
  await page.mouse.wheel(0, 300);
  // The card dismisses as soon as the wheel is forwarded, while the list glides.
  await page.waitForTimeout(120);
  const cardAfterWheelEarly = await page.locator('.hover-card').count();
  if (cardAfterWheelEarly !== 0) throw new Error('Transient hover card should dismiss when scrolling');
  await waitForScrollSettle(page.locator('.sensei-scroll'));
  // Wait past the hover delay to prove the glide (and its lingering hover
  // suppression) cannot open a card under the resting pointer afterwards.
  await page.waitForTimeout(550);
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
  const storedPrefs = await page.evaluate(() => JSON.parse(localStorage.getItem('miyo.prefs.v1') || '{}'));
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
