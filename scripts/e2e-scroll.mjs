// Smooth-scroll E2E for Miyo's eased wheel scrolling (lib/smoothScroll.ts).
//
// Covers:
//  (a) wheel over the reading pane and Sensei glides over many frames, settles,
//      never scrolls the neighbouring pane, and never opens a hover card while
//      content is sliding under a resting pointer; rapid ticks accumulate; a
//      deliberate hover right after the glide still opens;
//  (b) a tall hover card scrolls its own body with the glide, stays open at the
//      top/bottom edges and never moves the page behind it;
//  (c) wheel over the settings, library and kanji modals glides;
//  (d) prefers-reduced-motion: reduce applies the wheel delta instantly;
//  (e) short-card wheel forwarding still dismisses the card and glides the list;
//  (f) a programmatic Sensei reset (sentence view -> overview via Alt+Left) does
//      not suppress hovering a reading-pane word while/after Sensei glides;
// Plus nested scroll containers (innermost first, then walk outward) and
// deltaMode line/page normalisation via synthetic wheel events.
//
// Requires the mock AI server for the word-by-word / tall-card sections:
//   node scripts/mock-ai.mjs   (port 8787)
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
const profileDir = path.join(root, '.scratch', 'test-profile-scroll');
fs.rmSync(profileDir, { recursive: true, force: true });
const env = { ...process.env };
delete env.ELECTRON_RUN_AS_NODE;
delete env.ELECTRON_ENABLE_LOGGING;

const SAMPLE = '今日はちょっと疲れた。でも、推しの新曲を聴いたら元気が出た！明日も頑張ろう。';
// Long enough to make the reading pane, Sensei and the word-by-word view scroll.
const LONG_TEXT = [
  SAMPLE,
  SAMPLE,
  '図書館で本を借りた。明日は友達と映画を見に行く。',
  SAMPLE,
  '週末は家で音楽を聴きながらゆっくり休みたい。',
  SAMPLE,
  '朝の電車はとても混んでいたが、席に座ることができた。',
  SAMPLE,
].join('\n\n');

// Seed a vocabulary library before boot so the library modal's list overflows.
const SAVED_WORDS = ['推し', '新曲', '元気', '明日', '今日', '天気', '友達', '映画', '図書館', '音楽', '時間', '言葉'];
const SEED_LIBRARY = SAVED_WORDS.map((word, index) => ({
  id: `${word}::${word}`,
  word,
  reading: word,
  romaji: 'test',
  posLabel: 'Noun',
  category: 'noun',
  jlpt: ['N5'],
  gloss: `meaning of ${word}`,
  meanings: [`meaning of ${word}`, `second meaning of ${word}`],
  note: `A study note about ${word}. `.repeat(18),
  context: `A context sentence using ${word}. `.repeat(10),
  source: 'manual',
  savedAt: Date.now() - index * 1000,
  jishoUrl: `https://jisho.org/search/${encodeURIComponent(word)}`,
}));

const app = await electron.launch({
  executablePath: electronPath,
  args: ['.', '--user-data-dir=' + profileDir],
  cwd: root,
  env,
});
let page;
const results = [];

try {
  page = await app.firstWindow();
  page.on('pageerror', (err) => console.log('[pageerror]', err.message));
  page.on('console', (msg) => {
    if (msg.type() === 'error') console.log('[console.error]', msg.text());
  });
  await page.waitForSelector('.welcome', { timeout: 30000 });
  await page.waitForTimeout(500);
  await page.evaluate(async () => {
    await window.miyo.updateSettings({ baseUrl: 'http://127.0.0.1:8787', model: 'deepseek-chat' });
    await window.miyo.setApiKey('sk-mock-key');
  });
  await page.waitForSelector('.status-chip.is-on', { timeout: 5000 });

  await page.evaluate((words) => localStorage.setItem('miyo.savedWords.v1', JSON.stringify(words)), SEED_LIBRARY);
  await page.reload();
  await page.waitForSelector('.welcome', { timeout: 30000 });
  await page.waitForSelector('.status-chip.is-on', { timeout: 8000 });
  await page.waitForTimeout(600);
  const badge = await page.locator('.tb-badge').innerText().catch(() => '');
  if (!badge.includes(String(SAVED_WORDS.length))) {
    throw new Error(`Seeded library did not load (badge: ${JSON.stringify(badge)})`);
  }

  const originalBounds = await app.evaluate(({ BrowserWindow }) => {
    const win = BrowserWindow.getAllWindows()[0];
    return win.getBounds();
  });

  /* -------------------------------- Helpers -------------------------------- */

  const metrics = (selector) =>
    page.locator(selector).first().evaluate((el) => ({
      top: el.scrollTop,
      max: Math.max(0, el.scrollHeight - el.clientHeight),
      sh: el.scrollHeight,
      ch: el.clientHeight,
    }));

  // Smooth scrolling settles ~250-350 ms after the last tick; poll until the
  // container actually stops moving instead of guessing a delay.
  const waitForScrollSettle = async (locator, { timeout = 2000, stableFor = 140 } = {}) => {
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
      await page.waitForTimeout(35);
    }
    throw new Error(`Scroll did not settle within ${timeout} ms`);
  };

  // rAF sampler: records scrollTop + hover-card presence every frame so we can
  // prove a scroll was a multi-frame glide rather than a single-tick jump.
  const startSampler = async (selector) => {
    await page.evaluate((sel) => {
      const el = document.querySelector(sel);
      if (!el) throw new Error('Missing scroll container: ' + sel);
      const state = { samples: [], stop: false, start: performance.now() };
      window.__scrollProbe = state;
      const tick = () => {
        state.samples.push({
          t: performance.now() - state.start,
          top: el.scrollTop,
          card: !!document.querySelector('.hover-card'),
        });
        if (!state.stop) requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
    }, selector);
    // Let a couple of pre-wheel frames land so samples[0] is the start offset.
    await page.waitForTimeout(60);
  };

  const stopSampler = async () =>
    page.evaluate(() => {
      const state = window.__scrollProbe;
      if (!state) throw new Error('Scroll sampler was not started');
      state.stop = true;
      return state.samples;
    });

  const analyzeGlide = (samples, { label, minTravel = 40, maxSettleMs = 650, minIntermediate = 3 }) => {
    if (samples.length < 4) throw new Error(`${label}: too few animation frames (${samples.length})`);
    const start = samples[0].top;
    const end = samples[samples.length - 1].top;
    const travel = end - start;
    const absTravel = Math.abs(travel);
    if (absTravel < minTravel) throw new Error(`${label}: scroll moved only ${absTravel.toFixed(1)} px`);
    const dir = Math.sign(travel);
    let firstMove = -1;
    for (let i = 1; i < samples.length; i++) {
      if (Math.abs(samples[i].top - samples[i - 1].top) > 0.2) {
        firstMove = i;
        break;
      }
    }
    if (firstMove < 0) throw new Error(`${label}: scroll never moved`);
    let lastMove = firstMove;
    for (let i = firstMove + 1; i < samples.length; i++) {
      if (Math.abs(samples[i].top - samples[i - 1].top) > 0.2) lastMove = i;
    }
    for (let i = firstMove; i <= lastMove; i++) {
      if ((samples[i].top - samples[i - 1].top) * dir < -0.5) {
        throw new Error(`${label}: scroll reversed direction at frame ${i}`);
      }
    }
    const intermediate = samples.filter((s) => {
      const rel = (s.top - start) / travel;
      return rel > 0.02 && rel < 0.98;
    });
    if (intermediate.length < minIntermediate) {
      throw new Error(
        `${label}: jumped in one tick instead of gliding (${intermediate.length} intermediate frames)`,
      );
    }
    let maxStep = 0;
    for (let i = firstMove; i <= lastMove; i++) {
      maxStep = Math.max(maxStep, Math.abs(samples[i].top - samples[i - 1].top));
    }
    if (maxStep > absTravel * 0.75) {
      throw new Error(`${label}: one frame covered ${Math.round((maxStep / absTravel) * 100)}% of the travel`);
    }
    const settleMs = samples[lastMove].t - samples[firstMove].t;
    if (settleMs < 100) throw new Error(`${label}: settled in ${settleMs.toFixed(0)} ms (no eased glide)`);
    if (settleMs > maxSettleMs) throw new Error(`${label}: glide is floaty (${settleMs.toFixed(0)} ms)`);
    const tail = samples.slice(-3);
    if (tail.some((s) => Math.abs(s.top - end) > 0.5)) throw new Error(`${label}: did not settle cleanly`);
    return {
      label,
      start: +start.toFixed(1),
      end: +end.toFixed(1),
      travel: +travel.toFixed(1),
      frames: samples.length,
      intermediate: intermediate.length,
      maxStep: +maxStep.toFixed(1),
      settleMs: +settleMs.toFixed(0),
    };
  };

  // A point inside `selector` that is not over an editable control (wheel over
  // an input/select is intentionally left to native behaviour).
  const safePoint = async (selector) =>
    page.evaluate((sel) => {
      const el = document.querySelector(sel);
      if (!el) throw new Error('Missing container: ' + sel);
      const rect = el.getBoundingClientRect();
      const blocked = (x, y) => {
        const hit = document.elementFromPoint(x, y);
        return !hit || !!hit.closest('input, textarea, select, [contenteditable], [role="textbox"]');
      };
      for (const fy of [0.35, 0.5, 0.65, 0.25, 0.75, 0.15, 0.85]) {
        for (const fx of [0.5, 0.35, 0.65, 0.2, 0.8]) {
          const x = rect.left + rect.width * fx;
          const y = rect.top + rect.height * fy;
          if (
            x > rect.left + 6 &&
            x < rect.right - 6 &&
            y > rect.top + 6 &&
            y < rect.bottom - 6 &&
            !blocked(x, y)
          ) {
            return { x, y };
          }
        }
      }
      return { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
    }, selector);

  // A token visible inside the reading pane, so stationary-pointer glide tests
  // actually have words sliding underneath the cursor. `avoid` skips tokens
  // close to the current pointer: moving within the element that already sits
  // under the cursor fires no mouseover (and therefore no hover card), which
  // would make a "deliberate hover after glide" check meaningless.
  const visibleTokenPoint = async (avoid = null) =>
    page.evaluate(({ avoid }) => {
      const scroller = document.querySelector('.reading-scroll');
      if (!scroller) return null;
      const r = scroller.getBoundingClientRect();
      for (const token of document.querySelectorAll('.reading-text .token')) {
        const b = token.getBoundingClientRect();
        const x = b.left + b.width / 2;
        const y = b.top + b.height / 2;
        if (
          b.width > 10 &&
          b.height > 10 &&
          b.top > r.top + 40 &&
          b.bottom < r.bottom - 40 &&
          b.left > r.left + 10 &&
          b.right < r.right - 30 &&
          (!avoid || Math.hypot(x - avoid.x, y - avoid.y) > 90)
        ) {
          return { x, y, text: token.textContent || '' };
        }
      }
      return null;
    }, { avoid });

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

  const noteResult = (entry) => {
    results.push(entry);
    console.log('PASS', JSON.stringify(entry));
  };

  /* ----------------------------- Load a long text --------------------------- */

  await page.getByRole('button', { name: /Paste text/i }).click();
  await page.waitForSelector('.text-modal');
  await page.locator('#text-input-area').fill(LONG_TEXT);
  await page.locator('#text-input-area').press('Control+Enter');
  await page.waitForSelector('.reader-split', { timeout: 20000 });
  await page.waitForSelector('.overview-content .translation-card', { timeout: 20000 });
  await page.waitForTimeout(700);
  await page.mouse.move(6, 6);
  await page.waitForTimeout(350);

  const reading = page.locator('.reading-scroll');
  const sensei = page.locator('.sensei-scroll');
  const initialReading = await metrics('.reading-scroll');
  const initialSensei = await metrics('.sensei-scroll');
  if (initialReading.max < 300) throw new Error('Reading pane is not tall enough to scroll: ' + JSON.stringify(initialReading));
  if (initialSensei.max < 400) throw new Error('Sensei pane is not tall enough to scroll: ' + JSON.stringify(initialSensei));
  console.log('Loaded passage:', { reading: initialReading, sensei: initialSensei, sentences: await page.locator('.sentence').count() });

  /* ----------------- (a) reading pane & Sensei glide ---------------------- */

  // (a1) Wheel over the reading pane while the cursor rests on a word. The text
  // must glide over many frames and settle, without any hover card opening
  // mid-glide or after the glide from the word that slid under the cursor.
  const readAim = await visibleTokenPoint();
  if (!readAim) throw new Error('No visible token in the reading pane');
  await page.mouse.move(readAim.x, readAim.y);
  const readingBefore = await metrics('.reading-scroll');
  const senseiBefore = await metrics('.sensei-scroll');
  await startSampler('.reading-scroll');
  await page.mouse.wheel(0, 240);
  await page.waitForTimeout(950);
  const readingSamples = await stopSampler();
  const readingGlide = analyzeGlide(readingSamples, { label: 'reading pane', minTravel: 100 });
  if (readingSamples.some((s) => s.card)) {
    throw new Error('A hover card opened while the reading pane was gliding');
  }
  const readingAfter = await metrics('.reading-scroll');
  if (Math.abs(readingAfter.top - (readingBefore.top + 240)) > 4) {
    throw new Error(`Reading pane target mismatch: ${readingAfter.top} vs ${readingBefore.top + 240}`);
  }
  const senseiAfterReading = await metrics('.sensei-scroll');
  if (Math.abs(senseiAfterReading.top - senseiBefore.top) > 1) {
    throw new Error('Wheel over the reading pane also moved Sensei');
  }
  // Past the hover delay: a scroll-induced hover must never open a card later.
  await page.waitForTimeout(500);
  if ((await page.locator('.hover-card').count()) !== 0) {
    throw new Error('A hover card opened after the reading glide settled under a resting pointer');
  }
  noteResult({ test: 'reading glide', ...readingGlide, hoverCards: 0, senseiUnchanged: true });

  // (a1b) The post-glide suppression must not swallow a deliberate hover: after
  // the pane settles, moving the pointer onto another word still opens its card.
  await reading.evaluate((el) => {
    el.scrollTop = 0;
  });
  await page.mouse.move(6, 6);
  await page.waitForTimeout(400);
  const wheelAim = await visibleTokenPoint();
  await page.mouse.move(wheelAim.x, wheelAim.y);
  await page.mouse.wheel(0, 160);
  await waitForScrollSettle(reading);
  // Still inside (or just past) the post-glide suppression beat: aim at a word
  // far enough from the resting pointer that mouseover actually fires.
  const hoverAim = await visibleTokenPoint({ x: wheelAim.x, y: wheelAim.y });
  if (!hoverAim) throw new Error('No visible token after the reading glide');
  await page.mouse.move(hoverAim.x, hoverAim.y);
  await page.waitForSelector('.hover-card.is-ready', { timeout: 2600 });
  const hoverAfterGlide = await page.locator('.hover-card .hc-word').innerText().catch(() => '');
  await page.mouse.move(6, 6);
  await page.waitForTimeout(600);
  if ((await page.locator('.hover-card').count()) !== 0) throw new Error('Hover card did not close after deliberate hover');
  noteResult({ test: 'deliberate hover after glide', openedFor: hoverAfterGlide.trim() });

  // (a1c) Two rapid ticks accumulate into one target (100 + 80 = 180) instead
  // of the second tick replacing the first.
  await reading.evaluate((el) => {
    el.scrollTop = 0;
  });
  await page.mouse.move(6, 6);
  await page.waitForTimeout(400);
  const burstAim = await visibleTokenPoint();
  await page.mouse.move(burstAim.x, burstAim.y);
  await page.mouse.wheel(0, 100);
  await page.waitForTimeout(70);
  await page.mouse.wheel(0, 80);
  await waitForScrollSettle(reading);
  const burst = await metrics('.reading-scroll');
  if (Math.abs(burst.top - 180) > 4) {
    throw new Error(`Rapid wheel ticks did not accumulate: top=${burst.top}, expected 180`);
  }
  await page.waitForTimeout(500);
  if ((await page.locator('.hover-card').count()) !== 0) {
    throw new Error('A hover card opened during the rapid-tick glide');
  }
  noteResult({ test: 'rapid wheel ticks accumulate', top: burst.top, expected: 180 });

  // (a2) Wheel over the Sensei overview: glides, settles, doesn't move the
  // reading pane, and doesn't open a card either.
  await page.mouse.move(6, 6);
  await page.waitForTimeout(400);
  const senseiPoint = await safePoint('.sensei-scroll');
  await page.mouse.move(senseiPoint.x, senseiPoint.y);
  await page.waitForTimeout(120);
  const senseiBeforeGlide = await metrics('.sensei-scroll');
  const readingBeforeSensei = await metrics('.reading-scroll');
  await startSampler('.sensei-scroll');
  await page.mouse.wheel(0, 220);
  await page.waitForTimeout(950);
  const senseiSamples = await stopSampler();
  const senseiGlide = analyzeGlide(senseiSamples, { label: 'Sensei overview', minTravel: 100 });
  if (senseiSamples.some((s) => s.card)) throw new Error('A hover card opened while Sensei was gliding');
  const senseiAfter = await metrics('.sensei-scroll');
  if (Math.abs(senseiAfter.top - (senseiBeforeGlide.top + 220)) > 4) {
    throw new Error(`Sensei target mismatch: ${senseiAfter.top} vs ${senseiBeforeGlide.top + 220}`);
  }
  const readingAfterSensei = await metrics('.reading-scroll');
  if (Math.abs(readingAfterSensei.top - readingBeforeSensei.top) > 1) {
    throw new Error('Wheel over Sensei also moved the reading pane');
  }
  noteResult({ test: 'sensei glide', ...senseiGlide, readingUnchanged: true });

  /* ----------------------- (b) tall hover-card body ------------------------ */

  await page.mouse.move(6, 6);
  await page.waitForTimeout(400);
  const oshi = page.locator('.token', { hasText: /^推し$/ }).first();
  await oshi.scrollIntoViewIfNeeded();
  await page.waitForTimeout(300);
  await oshi.hover();
  await page.waitForSelector('.hover-card.is-ready', { timeout: 5000 });
  await waitForCardDictionary();
  await page.waitForTimeout(350);
  if ((await page.locator('.hover-card.is-pinned').count()) !== 0) {
    throw new Error('Tall-card check unexpectedly pinned');
  }
  const cardBody = page.locator('.hover-card .hc-body');
  const cardBodyBefore = await cardBody.evaluate((el) => ({
    top: el.scrollTop,
    sh: el.scrollHeight,
    ch: el.clientHeight,
  }));
  const cardBodyMax = cardBodyBefore.sh - cardBodyBefore.ch;
  if (cardBodyMax < 50) {
    throw new Error(
      `Expected the 推し hover-card body to overflow by at least 50 px, got ${cardBodyMax}. ` +
        'This check needs the overview state (highlight context) so the card is tall.',
    );
  }
  // Stay inside the body's scroll range so the tick produces a full glide, not a clamp.
  const bodyDelta = Math.min(110, Math.max(50, cardBodyMax - 10));
  console.log('Tall card body:', { ...cardBodyBefore, max: cardBodyMax, delta: bodyDelta });
  const readingBeforeCard = await metrics('.reading-scroll');
  const senseiBeforeCard = await metrics('.sensei-scroll');
  const cardBodyBox = await cardBody.boundingBox();
  await page.mouse.move(cardBodyBox.x + cardBodyBox.width / 2, cardBodyBox.y + Math.min(80, cardBodyBox.height / 2));
  await page.waitForTimeout(150);

  // Down inside the body: multi-frame glide, stays open, page behind untouched.
  await startSampler('.hover-card .hc-body');
  await page.mouse.wheel(0, bodyDelta);
  await page.waitForTimeout(90);
  const cardOpenDuring = await page.locator('.hover-card.is-ready').count();
  const pinnedDuring = await page.locator('.hover-card.is-pinned').count();
  if (cardOpenDuring !== 1) throw new Error('Tall hover card dismissed mid-glide');
  if (pinnedDuring !== 0) throw new Error('Tall transient card turned pinned while scrolling');
  await page.waitForTimeout(880);
  const bodySamples = await stopSampler();
  const bodyGlide = analyzeGlide(bodySamples, {
    label: 'tall hover-card body',
    minTravel: Math.max(40, Math.floor(bodyDelta * 0.6)),
  });
  const cardBodyMid = await cardBody.evaluate((el) => ({
    top: el.scrollTop,
    sh: el.scrollHeight,
    ch: el.clientHeight,
  }));
  const readingAfterCard = await metrics('.reading-scroll');
  const senseiAfterCard = await metrics('.sensei-scroll');
  if (Math.abs(cardBodyMid.top - (cardBodyBefore.top + bodyDelta)) > 4) {
    throw new Error(`Tall-card body target mismatch: ${cardBodyMid.top} vs ${cardBodyBefore.top + bodyDelta}`);
  }
  if ((await page.locator('.hover-card.is-ready').count()) !== 1) {
    throw new Error('Tall hover card closed after its body settled');
  }
  if (Math.abs(readingAfterCard.top - readingBeforeCard.top) > 1) {
    throw new Error('Tall hover-card scroll leaked to the reading pane');
  }
  if (Math.abs(senseiAfterCard.top - senseiBeforeCard.top) > 1) {
    throw new Error('Tall hover-card scroll leaked to Sensei');
  }
  noteResult({ test: 'tall hover-card body glide', ...bodyGlide, cardStayedOpen: true });

  // Bottom edge: keep scrolling, card stays open and the page stays put.
  await page.mouse.wheel(0, 2000);
  await waitForScrollSettle(cardBody);
  await page.waitForTimeout(120);
  const bodyAtBottom = await cardBody.evaluate((el) => ({
    top: el.scrollTop,
    sh: el.scrollHeight,
    ch: el.clientHeight,
  }));
  if (bodyAtBottom.top + bodyAtBottom.ch < bodyAtBottom.sh - 2) {
    throw new Error('Wheel did not reach the bottom of the hover-card body');
  }
  await page.mouse.wheel(0, 400);
  await page.waitForTimeout(300);
  const bodyAfterEdge = await cardBody.evaluate((el) => ({
    top: el.scrollTop,
    sh: el.scrollHeight,
    ch: el.clientHeight,
  }));
  if ((await page.locator('.hover-card.is-ready').count()) !== 1) {
    throw new Error('Tall transient hover card dismissed at its bottom edge');
  }
  if (Math.abs(bodyAfterEdge.top - bodyAtBottom.top) > 1) {
    throw new Error('Tall transient hover card moved past its bottom edge');
  }
  await page.mouse.wheel(0, -160);
  await waitForScrollSettle(cardBody);
  await page.waitForTimeout(120);
  const bodyAfterUp = await cardBody.evaluate((el) => el.scrollTop);
  if (bodyAfterUp >= bodyAtBottom.top - 10) throw new Error('Scrolling up inside the hover card did not work');
  if ((await page.locator('.hover-card.is-ready').count()) !== 1) {
    throw new Error('Tall hover card dismissed while scrolling back up');
  }
  await page.mouse.wheel(0, -2000);
  await waitForScrollSettle(cardBody);
  await page.waitForTimeout(120);
  const bodyAtTop = await cardBody.evaluate((el) => el.scrollTop);
  if (bodyAtTop > 1) throw new Error('Wheel did not return to the top of the hover-card body');
  await page.mouse.wheel(0, -300);
  await page.waitForTimeout(300);
  if ((await page.locator('.hover-card.is-ready').count()) !== 1) {
    throw new Error('Tall transient hover card dismissed at its top edge');
  }
  if ((await cardBody.evaluate((el) => el.scrollTop)) > 1) {
    throw new Error('Tall transient hover card moved past its top edge');
  }
  const readingAfterEdges = await metrics('.reading-scroll');
  const senseiAfterEdges = await metrics('.sensei-scroll');
  if (Math.abs(readingAfterEdges.top - readingBeforeCard.top) > 1 || Math.abs(senseiAfterEdges.top - senseiBeforeCard.top) > 1) {
    throw new Error('Tall hover-card edge scrolling leaked to the page behind it');
  }
  noteResult({ test: 'tall hover-card edges', bottom: bodyAtBottom.top, top: bodyAtTop, stayedOpen: true });
  await page.screenshot({ path: path.join(outDir, 'scroll-01-tall-card.png') });

  await page.mouse.move(6, 6);
  await page.waitForTimeout(600);
  if ((await page.locator('.hover-card').count()) !== 0) throw new Error('Tall hover card did not close after leaving');

  // (a3) Selecting a sentence resets Sensei to the top (smoothScrollTo); the
  // panel must end at the top once the sentence view has settled.
  const shinkyokuRow = page.locator('.sentence-row').filter({ hasText: '新曲' }).first();
  await shinkyokuRow.scrollIntoViewIfNeeded();
  await page.waitForTimeout(300);
  await shinkyokuRow.click();
  await page.waitForSelector('.wb-row', { timeout: 15000 });
  await page.waitForTimeout(700);
  const senseiAfterSelect = await metrics('.sensei-scroll');
  if (senseiAfterSelect.top > 1) {
    throw new Error('Sensei did not return to the top after selecting a sentence: ' + senseiAfterSelect.top);
  }
  noteResult({ test: 'sensei reset to top', top: senseiAfterSelect.top });

  /* -------- (f) programmatic Sensei reset must not suppress reading hover --- */

  // Regression: navigating sentence view -> overview (Alt+Left) glides Sensei
  // back to the top via smoothScrollTo. That is programmatic, so it must stay
  // silent: moving onto a reading-pane word while Sensei is still gliding has
  // to open its hover card (no pointer jiggle required).
  const navAimPre = await safePoint('.sensei-scroll');
  await page.mouse.move(navAimPre.x, navAimPre.y);
  await page.waitForTimeout(150);
  await page.mouse.wheel(0, 240);
  await waitForScrollSettle(sensei);
  await page.waitForTimeout(700); // let the wheel glide's own suppression fully expire
  const senseiBeforeNav = await metrics('.sensei-scroll');
  if (senseiBeforeNav.top < 100) {
    throw new Error('Sensei did not scroll down before the Alt+Left reset check: ' + JSON.stringify(senseiBeforeNav));
  }
  await page.keyboard.press('Alt+ArrowLeft');
  const navHoverAim = await visibleTokenPoint();
  if (!navHoverAim) throw new Error('No visible reading token for the Alt+Left hover check');
  await page.mouse.move(navHoverAim.x, navHoverAim.y);
  await page.waitForSelector('.hover-card.is-ready', { timeout: 2800 });
  const navHoverWord = (await page.locator('.hover-card .hc-word').innerText()).trim();
  await page.mouse.move(6, 6);
  await page.waitForTimeout(650);
  if ((await page.locator('.hover-card').count()) !== 0) throw new Error('Alt+Left regression-check card did not close');
  const senseiAfterNav = await metrics('.sensei-scroll');
  if (senseiAfterNav.top > 1) {
    throw new Error('Sensei programmatic reset after Alt+Left did not reach the top: ' + senseiAfterNav.top);
  }
  if ((await page.locator('.overview-content').count()) !== 1) {
    throw new Error('Alt+Left did not return Sensei to the overview');
  }
  noteResult({
    test: 'programmatic Sensei reset keeps reading hover alive',
    openedFor: navHoverWord,
    senseiResetTop: senseiAfterNav.top,
  });

  /* ----------------------- (c) modal scroll glides ------------------------- */

  // (c1) Settings: wheel the content pane (whichever tab overflows most).
  await page.getByRole('button', { name: 'Open settings' }).click();
  await page.waitForSelector('.settings-modal');
  await page.waitForTimeout(450);
  const settingsNav = page.locator('.settings-nav-item');
  const navCount = await settingsNav.count();
  if (navCount === 0) throw new Error('No settings tabs found');
  let chosenSettingsTab = null;
  for (let i = 0; i < navCount; i++) {
    await settingsNav.nth(i).click();
    await page.waitForTimeout(360);
    const m = await metrics('.settings-content');
    if (m.max >= 120) {
      chosenSettingsTab = (await settingsNav.nth(i).innerText()).replace(/\s+/g, ' ').trim();
      break;
    }
  }
  if (!chosenSettingsTab) throw new Error('No settings tab overflows at the default window size');
  const settingsPoint = await safePoint('.settings-content');
  await page.mouse.move(settingsPoint.x, settingsPoint.y);
  await page.waitForTimeout(150);
  const settingsBefore = await metrics('.settings-content');
  await startSampler('.settings-content');
  await page.mouse.wheel(0, 220);
  await page.waitForTimeout(950);
  const settingsSamples = await stopSampler();
  const settingsGlide = analyzeGlide(settingsSamples, { label: 'settings modal', minTravel: 100 });
  const settingsAfter = await metrics('.settings-content');
  const settingsExpected = Math.min(settingsBefore.top + 220, settingsAfter.max);
  if (Math.abs(settingsAfter.top - settingsExpected) > 4) {
    throw new Error(`Settings target mismatch: ${settingsAfter.top} vs ${settingsExpected}`);
  }
  noteResult({ test: 'settings modal glide', tab: chosenSettingsTab, ...settingsGlide });
  await page.screenshot({ path: path.join(outDir, 'scroll-02-settings.png') });
  await page.keyboard.press('Escape');
  await page.waitForTimeout(500);
  if ((await page.locator('.settings-modal').count()) !== 0) throw new Error('Settings modal did not close');

  // (c2) Library: the seeded list and (when it overflows) the detail pane.
  await page.mouse.move(6, 6);
  await page.waitForTimeout(300);
  await page.getByRole('button', { name: 'Open your vocabulary library' }).click();
  await page.waitForSelector('.library-modal');
  await page.waitForSelector('.library-item');
  await page.waitForTimeout(450);
  const listBefore = await metrics('.library-list');
  if (listBefore.max < 150) throw new Error('Library list does not overflow: ' + JSON.stringify(listBefore));
  const listPoint = await safePoint('.library-list');
  await page.mouse.move(listPoint.x, listPoint.y);
  await page.waitForTimeout(150);
  await startSampler('.library-list');
  await page.mouse.wheel(0, 220);
  await page.waitForTimeout(950);
  const listSamples = await stopSampler();
  const listGlide = analyzeGlide(listSamples, { label: 'library list', minTravel: 100 });
  const listAfter = await metrics('.library-list');
  if (Math.abs(listAfter.top - Math.min(listBefore.top + 220, listAfter.max)) > 4) {
    throw new Error(`Library list target mismatch: ${listAfter.top}`);
  }
  noteResult({ test: 'library list glide', ...listGlide });

  const detailBefore = await metrics('.library-detail');
  let detailGlide = null;
  if (detailBefore.max >= 80) {
    const detailPoint = await safePoint('.library-detail');
    await page.mouse.move(detailPoint.x, detailPoint.y);
    await page.waitForTimeout(150);
    await startSampler('.library-detail');
    await page.mouse.wheel(0, 180);
    await page.waitForTimeout(950);
    const detailSamples = await stopSampler();
    detailGlide = analyzeGlide(detailSamples, { label: 'library detail', minTravel: 60 });
    const detailAfter = await metrics('.library-detail');
    if (Math.abs(detailAfter.top - Math.min(detailBefore.top + 180, detailAfter.max)) > 4) {
      throw new Error(`Library detail target mismatch: ${detailAfter.top}`);
    }
    noteResult({ test: 'library detail glide', ...detailGlide });
  }
  await page.screenshot({ path: path.join(outDir, 'scroll-03-library.png') });
  await page.keyboard.press('Escape');
  await page.waitForTimeout(500);
  if ((await page.locator('.library-modal').count()) !== 0) throw new Error('Library modal did not close');

  // (c3) Kanji sheet: at the default 780 px-tall window the sheet fits without
  // scrolling, so shrink to the minimum window size to exercise its scroll
  // container the way it behaves on a smaller display.
  await page.mouse.move(6, 6);
  await page.waitForTimeout(350);
  await app.evaluate(({ BrowserWindow }) => {
    const win = BrowserWindow.getAllWindows()[0];
    win.setBounds({ ...win.getBounds(), width: 860, height: 600 });
  });
  await page.waitForTimeout(650);
  await oshi.scrollIntoViewIfNeeded();
  await page.waitForTimeout(300);
  await oshi.hover();
  await page.waitForSelector('.hover-card.is-ready', { timeout: 5000 });
  await page.waitForTimeout(350);
  const kanjiLink = page.locator('.hover-card .hc-kanji-link').first();
  if ((await kanjiLink.count()) === 0) throw new Error('No kanji link in the hover card');
  await kanjiLink.click();
  await page.waitForSelector('.kanji-modal', { timeout: 8000 });
  await page.waitForSelector('.kanji-modal .kanji-grid', { timeout: 10000 });
  await page.waitForTimeout(650);
  const kanjiBefore = await metrics('.kanji-body');
  if (kanjiBefore.max < 40) throw new Error('Kanji body is not scrollable even at the minimum window size: ' + JSON.stringify(kanjiBefore));
  const kanjiPoint = await safePoint('.kanji-body');
  await page.mouse.move(kanjiPoint.x, kanjiPoint.y);
  await page.waitForTimeout(150);
  await startSampler('.kanji-body');
  await page.mouse.wheel(0, 120);
  await page.waitForTimeout(950);
  const kanjiSamples = await stopSampler();
  const kanjiGlide = analyzeGlide(kanjiSamples, { label: 'kanji modal', minTravel: 30 });
  const kanjiAfter = await metrics('.kanji-body');
  if (Math.abs(kanjiAfter.top - Math.min(kanjiBefore.top + 120, kanjiAfter.max)) > 4) {
    throw new Error(`Kanji body target mismatch: ${kanjiAfter.top}`);
  }
  noteResult({ test: 'kanji modal glide', windowHeight: 600, ...kanjiGlide });
  await page.screenshot({ path: path.join(outDir, 'scroll-04-kanji.png') });
  await page.keyboard.press('Escape');
  await page.waitForTimeout(450);
  if ((await page.locator('.kanji-modal').count()) !== 0) throw new Error('Kanji modal did not close');
  await page.keyboard.press('Escape');
  await page.waitForTimeout(450);
  if ((await page.locator('.hover-card').count()) !== 0) throw new Error('Pinned card did not close after the kanji sheet');
  await app.evaluate(({ BrowserWindow }, bounds) => {
    const win = BrowserWindow.getAllWindows()[0];
    win.setBounds(bounds);
  }, originalBounds);
  await page.waitForTimeout(650);

  /* ------------------ (e) short-card wheel forwarding ----------------------- */

  await page.mouse.move(6, 6);
  await page.waitForTimeout(400);
  // The Alt+Left check above returned Sensei to the overview; reopen the 新曲
  // sentence breakdown so the word-by-word rows are available again.
  if ((await page.locator('.wb-row').count()) === 0) {
    const reopenRow = page.locator('.sentence-row').filter({ hasText: '新曲' }).first();
    if ((await reopenRow.count()) === 0) throw new Error('Could not reopen the 新曲 sentence breakdown');
    await reopenRow.scrollIntoViewIfNeeded();
    await page.waitForTimeout(300);
    await reopenRow.click();
    await page.waitForSelector('.wb-row', { timeout: 15000 });
    await page.waitForTimeout(700);
  }
  const shortRow = page.locator('.wb-row').filter({ hasText: /^新曲/ }).first();
  if ((await shortRow.count()) === 0) throw new Error('Could not find the 新曲 word row for the short-card test');
  await shortRow.scrollIntoViewIfNeeded();
  await page.waitForTimeout(300);
  const beforeShort = await metrics('.sensei-scroll');
  const headroom = beforeShort.max - beforeShort.top;
  if (headroom < 90) {
    throw new Error(`Not enough Sensei scroll headroom below 新曲: ${JSON.stringify(beforeShort)}`);
  }
  const forwardDelta = Math.min(260, Math.max(60, Math.floor(headroom - 10)));
  await shortRow.hover();
  await page.waitForSelector('.hover-card.is-ready', { timeout: 3000 });
  await waitForCardDictionary();
  await page.waitForTimeout(300);
  if ((await page.locator('.hover-card.is-pinned').count()) !== 0) throw new Error('Short-card check unexpectedly pinned');
  const shortBody = await page.locator('.hover-card .hc-body').evaluate((el) => ({
    sh: el.scrollHeight,
    ch: el.clientHeight,
  }));
  if (shortBody.sh > shortBody.ch + 1) {
    throw new Error('Expected the 新曲 hover card to be short; pick another row for the forwarding test');
  }
  const shortCardBox = await page.locator('.hover-card').boundingBox();
  const senseiBeforeForward = await metrics('.sensei-scroll');
  await page.mouse.move(shortCardBox.x + shortCardBox.width / 2, shortCardBox.y + shortCardBox.height / 2);
  await page.waitForTimeout(150);
  if ((await page.locator('.hover-card.is-pinned').count()) !== 0) throw new Error('Transient card turned pinned while entering');
  await startSampler('.sensei-scroll');
  await page.mouse.wheel(0, forwardDelta);
  await page.waitForTimeout(110);
  const cardAfterForward = await page.locator('.hover-card').count();
  if (cardAfterForward !== 0) throw new Error('Short transient hover card did not dismiss when forwarding the wheel');
  await page.waitForTimeout(840);
  const forwardSamples = await stopSampler();
  const forwardGlide = analyzeGlide(forwardSamples, {
    label: 'short-card forwarding',
    minTravel: Math.max(40, Math.floor(forwardDelta * 0.6)),
  });
  const senseiAfterForward = await metrics('.sensei-scroll');
  const forwardExpected = Math.min(senseiBeforeForward.top + forwardDelta, senseiAfterForward.max);
  if (Math.abs(senseiAfterForward.top - forwardExpected) > 4) {
    throw new Error(`Forwarded scroll target mismatch: ${senseiAfterForward.top} vs ${forwardExpected}`);
  }
  // Wait past the hover delay: the list gliding under the now-resting pointer
  // must not pop a new card open after the card was dismissed.
  await page.waitForTimeout(600);
  if ((await page.locator('.hover-card').count()) !== 0) {
    throw new Error('A hover card opened after the forwarded glide settled');
  }
  noteResult({ test: 'short-card forwarding', delta: forwardDelta, ...forwardGlide, cardDismissed: true });

  /* -------------------- nested scroll containers (bonus) -------------------- */

  // Synthetic nested scrollers: the innermost container with room scrolls
  // first; once it is at its edge the wheel walks outward to its parent.
  await page.mouse.move(6, 6);
  await page.waitForTimeout(300);
  await page.evaluate(() => {
    const host = document.createElement('div');
    host.id = 'scroll-probe-nest';
    host.style.cssText =
      'position:fixed;right:20px;bottom:20px;width:240px;height:220px;z-index:99999;background:#fff;border:1px solid #000;overflow-y:auto';
    const inner = document.createElement('div');
    inner.id = 'scroll-probe-inner';
    inner.style.cssText = 'height:140px;overflow-y:auto;border:1px solid #888;margin:12px';
    const innerContent = document.createElement('div');
    innerContent.style.cssText = 'height:420px;background:linear-gradient(#eee,#999)';
    inner.appendChild(innerContent);
    const rest = document.createElement('div');
    rest.style.cssText = 'height:500px;background:linear-gradient(#ddd,#777)';
    host.appendChild(inner);
    host.appendChild(rest);
    document.body.appendChild(host);
  });
  await page.waitForTimeout(200);
  const nestPoint = await page.evaluate(() => {
    const inner = document.querySelector('#scroll-probe-inner');
    const b = inner.getBoundingClientRect();
    return { x: b.left + b.width / 2, y: b.top + b.height / 2 };
  });
  await page.mouse.move(nestPoint.x, nestPoint.y);
  await page.waitForTimeout(120);
  const nestState = () =>
    page.evaluate(() => ({
      inner: document.querySelector('#scroll-probe-inner').scrollTop,
      outer: document.querySelector('#scroll-probe-nest').scrollTop,
      innerMax:
        document.querySelector('#scroll-probe-inner').scrollHeight -
        document.querySelector('#scroll-probe-inner').clientHeight,
    }));
  await page.mouse.wheel(0, 120);
  await page.waitForTimeout(700);
  let nest = await nestState();
  if (Math.abs(nest.inner - 120) > 4 || Math.abs(nest.outer) > 1) {
    throw new Error('Inner nested scroll container did not receive the wheel first: ' + JSON.stringify(nest));
  }
  await page.mouse.wheel(0, 2000);
  await page.waitForTimeout(800);
  nest = await nestState();
  if (Math.abs(nest.inner - nest.innerMax) > 2 || Math.abs(nest.outer) > 1) {
    throw new Error('Inner container did not clamp at its edge before chaining: ' + JSON.stringify(nest));
  }
  await page.mouse.wheel(0, 120);
  await page.waitForTimeout(700);
  nest = await nestState();
  if (Math.abs(nest.outer - 120) > 4 || Math.abs(nest.inner - nest.innerMax) > 2) {
    throw new Error('Wheel did not walk outward to the parent scroller at the inner edge: ' + JSON.stringify(nest));
  }
  await page.evaluate(() => document.querySelector('#scroll-probe-nest')?.remove());
  await page.mouse.move(6, 6);
  await page.waitForTimeout(300);
  noteResult({ test: 'nested scroll containers', innerFirst: 120, innerMax: +nest.innerMax.toFixed(1), outerAfterEdge: nest.outer });

  /* --------------- deltaMode line/page normalisation (bonus) ---------------- */

  // Synthetic wheel events let us exercise the line/page branches of the wheel
  // normaliser that a Windows mouse never produces (deltaMode 0).
  await reading.evaluate((el) => {
    el.scrollTop = 0;
  });
  await page.mouse.move(6, 6);
  await page.waitForTimeout(350);
  const lineExpected = await page.evaluate(() => {
    const target = document.querySelector('.reading-text');
    const raw = parseFloat(getComputedStyle(target).lineHeight);
    const lineHeight = Number.isFinite(raw) && raw > 0 ? raw : 16;
    target.dispatchEvent(
      new WheelEvent('wheel', { deltaY: 2, deltaMode: 1, bubbles: true, cancelable: true, clientX: 400, clientY: 400 }),
    );
    return Math.min(2 * lineHeight, (() => {
      const el = document.querySelector('.reading-scroll');
      return el.scrollHeight - el.clientHeight;
    })());
  });
  await waitForScrollSettle(reading);
  const lineTop = (await metrics('.reading-scroll')).top;
  if (Math.abs(lineTop - lineExpected) > 5) {
    throw new Error(`Line-mode wheel delta not normalised: top=${lineTop}, expected ${lineExpected}`);
  }
  const pageExpected = await page.evaluate(() => {
    const el = document.querySelector('.reading-scroll');
    el.scrollTop = 0;
    const target = document.querySelector('.reading-text');
    target.dispatchEvent(
      new WheelEvent('wheel', { deltaY: 1, deltaMode: 2, bubbles: true, cancelable: true, clientX: 400, clientY: 400 }),
    );
    return Math.min(el.clientHeight, el.scrollHeight - el.clientHeight);
  });
  await waitForScrollSettle(reading);
  const pageTop = (await metrics('.reading-scroll')).top;
  if (Math.abs(pageTop - pageExpected) > 5) {
    throw new Error(`Page-mode wheel delta not normalised: top=${pageTop}, expected ${pageExpected}`);
  }
  noteResult({ test: 'deltaMode normalisation', lineTop: +lineTop.toFixed(1), lineExpected: +lineExpected.toFixed(1), pageTop: +pageTop.toFixed(1), pageExpected: +pageExpected.toFixed(1) });

  /* ---------------------- (d) reduced motion is instant --------------------- */

  await reading.evaluate((el) => {
    el.scrollTop = 0;
  });
  await page.mouse.move(6, 6);
  await page.waitForTimeout(500);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const reducedNow = await page.evaluate(() => window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  if (!reducedNow) throw new Error('Could not enable prefers-reduced-motion emulation');
  const reducedAim = await visibleTokenPoint();
  if (!reducedAim) throw new Error('No visible token for the reduced-motion check');
  await page.mouse.move(reducedAim.x, reducedAim.y);
  await page.waitForTimeout(80);
  const reducedBefore = await metrics('.reading-scroll');
  await startSampler('.reading-scroll');
  await page.mouse.wheel(0, 200);
  const immediateTop = await reading.evaluate((el) => el.scrollTop);
  await page.waitForTimeout(650);
  const reducedSamples = await stopSampler();
  const reducedEnd = reducedSamples[reducedSamples.length - 1].top;
  if (Math.abs(reducedEnd - (reducedBefore.top + 200)) > 4) {
    throw new Error(`Reduced-motion target mismatch: ${reducedEnd} vs ${reducedBefore.top + 200}`);
  }
  const reducedIntermediate = reducedSamples.filter((s) => {
    const rel = (s.top - reducedBefore.top) / 200;
    return rel > 0.02 && rel < 0.98;
  });
  if (reducedIntermediate.length > 0) {
    throw new Error(`Reduced-motion scroll still eased through ${reducedIntermediate.length} intermediate frames`);
  }
  const firstChanged = reducedSamples.find((s) => Math.abs(s.top - reducedBefore.top) > 0.5);
  if (!firstChanged) throw new Error('Reduced-motion wheel did not move the reading pane');
  if (Math.abs(immediateTop - (reducedBefore.top + 200)) > 5) {
    throw new Error(`Reduced-motion wheel was not immediate: scrollTop=${immediateTop} right after the tick`);
  }
  await page.waitForTimeout(450);
  if ((await page.locator('.hover-card').count()) !== 0) {
    throw new Error('Reduced-motion scroll under a resting pointer opened a hover card');
  }
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  const reducedGlide = {
    label: 'reduced motion',
    start: +reducedBefore.top.toFixed(1),
    end: +reducedEnd.toFixed(1),
    intermediate: reducedIntermediate.length,
    firstChangeFrameMs: +firstChanged.t.toFixed(0),
    immediateTop: +immediateTop.toFixed(1),
  };
  noteResult({ test: 'reduced motion instant', ...reducedGlide, hoverCards: 0 });
  console.log('Immediate reduced-motion scrollTop after wheel:', immediateTop);

  await page.mouse.move(6, 6);
  await page.waitForTimeout(300);
  await page.screenshot({ path: path.join(outDir, 'scroll-05-final.png') });
  console.log('SCROLL_E2E_OK', JSON.stringify(results));
} catch (error) {
  console.error('Scroll E2E failed:', error);
  if (page && !page.isClosed()) {
    try {
      console.log('STATE:', (await page.locator('body').innerText()).replace(/\n+/g, ' | ').slice(0, 1600));
      await page.screenshot({ path: path.join(outDir, 'scroll-failure.png') });
    } catch {}
  }
  process.exitCode = 1;
} finally {
  await app.close().catch(() => undefined);
}
