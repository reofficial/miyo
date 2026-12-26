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
const profileDir = path.join(root, '.scratch', 'test-profile-ai');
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

let readerPage;
try {
  readerPage = await app.firstWindow();
  readerPage.on('console', (msg) => {
    if (msg.type() === 'error' || msg.type() === 'warning') console.log('[reader]', msg.type(), msg.text().slice(0, 400));
  });
  readerPage.on('pageerror', (err) => console.log('[pageerror]', err.message));
  await readerPage.waitForSelector('.welcome', { timeout: 30000 });
  await readerPage.waitForTimeout(600);

  // Configure the mock endpoint via the renderer bridge.
  const configured = await readerPage.evaluate(async () => {
    await window.miyo.updateSettings({ baseUrl: 'http://127.0.0.1:8787', model: 'deepseek-chat' });
    return window.miyo.setApiKey('sk-mock-key');
  });
  console.log('Configured:', {
    provider: configured.provider,
    hasApiKey: configured.hasApiKey,
    baseUrl: configured.baseUrl,
    model: configured.model,
  });
  await readerPage.waitForSelector('.status-chip.is-on', { timeout: 5000 });
  await readerPage.waitForTimeout(250);

  // Settings -> test connection against the mock.
  await readerPage.getByRole('button', { name: 'Open settings' }).click();
  await readerPage.waitForSelector('.settings-modal');
  await readerPage.getByRole('button', { name: /Test connection/i }).click();
  await readerPage.waitForSelector('.test-result.is-ok', { timeout: 15000 });
  console.log('Test result:', await readerPage.locator('.test-result').innerText());
  await readerPage.waitForTimeout(200);
  await readerPage.screenshot({ path: path.join(outDir, '20-settings-sensei-online.png') });
  await readerPage.keyboard.press('Escape');
  await readerPage.waitForTimeout(300);

  // Open the sample passage; grab the loading state while the mock "thinks".
  await readerPage.getByRole('button', { name: /Try a sample passage/i }).click();
  await readerPage.waitForSelector('.reader-split', { timeout: 15000 });
  await readerPage.waitForTimeout(120);
  await readerPage.screenshot({ path: path.join(outDir, '21-overview-loading.png') });
  console.log('Skeleton visible:', await readerPage.locator('.sensei-skeleton').count());
  await readerPage.waitForSelector('.overview-content .translation-card', { timeout: 15000 });
  await readerPage.waitForTimeout(500);
  await readerPage.screenshot({ path: path.join(outDir, '22-overview-done.png') });
  console.log('Overview translation:', await readerPage.locator('.tc-translation').first().innerText());
  console.log('Highlights:', await readerPage.locator('.highlight-card').count(), 'sentence rows:', await readerPage.locator('.sentence-row').count());

  // Hover the slang token 推し before sentence analysis.
  const oshi = readerPage.locator('.token', { hasText: /^推し$/ }).first();
  await oshi.hover();
  await readerPage.waitForSelector('.hover-card.is-ready .hc-word');
  await readerPage.waitForTimeout(900);
  console.log('Hover card word (before detail):', await readerPage.locator('.hc-word').innerText());
  console.log('Hover card text (before detail):', (await readerPage.locator('.hover-card').innerText()).replace(/\n+/g, ' | ').slice(0, 500));
  await readerPage.screenshot({ path: path.join(outDir, '23-hover-oshi-before.png') });

  // Click the word: it must pin only its card. Sensei's panel stays on the overview.
  await oshi.click();
  await readerPage.waitForSelector('.hover-card.is-ready.is-pinned', { timeout: 2000 });
  await readerPage.waitForTimeout(400);
  const rightAfterWordPin = {
    overview: await readerPage.locator('.overview-content').count(),
    sentenceView: await readerPage.locator('.sentence-view').count(),
    sentenceRows: await readerPage.locator('.sentence-row').count(),
  };
  console.log('Word click → right panel:', rightAfterWordPin);
  if (rightAfterWordPin.overview !== 1) throw new Error('Pinning a word changed Sensei away from the overview');
  if (rightAfterWordPin.sentenceView !== 0) throw new Error('Pinning a word opened a sentence breakdown');
  await readerPage.screenshot({ path: path.join(outDir, '24-word-pinned-overview.png') });

  // Close the card, then explicitly open sentence 2 (which contains 推し) from its row.
  await readerPage.keyboard.press('Escape');
  await readerPage.waitForTimeout(200);
  await readerPage.locator('.sentence-row').nth(1).click();
  await readerPage.waitForSelector('.sentence-view .sentence-focus', { timeout: 5000 });
  await readerPage.waitForTimeout(120);
  await readerPage.screenshot({ path: path.join(outDir, '24-sentence-loading.png') });
  await readerPage.waitForSelector('.wb-row', { timeout: 15000 });
  await readerPage.waitForTimeout(800);
  const selectedSentenceText = (await readerPage.locator('.sentence-focus').innerText()).replace(/\n+/g, ' | ');
  console.log('Selected sentence:', selectedSentenceText);
  if (!selectedSentenceText.includes('推し')) throw new Error('Sentence row did not open the expected sentence');
  console.log('Detail translation:', await readerPage.locator('.sentence-view .tc-translation').innerText());
  console.log('Notes:', await readerPage.locator('.note-list li').count(), 'word rows:', await readerPage.locator('.wb-row').count());

  // Pin 推し again while the breakdown is showing: Sensei must stay on sentence 2.
  await oshi.click();
  await readerPage.waitForSelector('.hover-card.is-ready.is-pinned', { timeout: 2500 });
  await readerPage.waitForTimeout(500);
  const rightAfterDetailPin = {
    sentenceView: await readerPage.locator('.sentence-view').count(),
    focused: (await readerPage.locator('.sentence-focus').innerText().catch(() => '')).replace(/\n+/g, ' | '),
  };
  console.log('Word click while sentence open → right panel:', rightAfterDetailPin);
  if (rightAfterDetailPin.sentenceView !== 1 || !rightAfterDetailPin.focused.includes('推し')) {
    throw new Error('Pinning a word should not replace the sentence breakdown');
  }
  console.log('Hover card word (after detail):', await readerPage.locator('.hc-word').innerText());
  console.log('Hover card text (after detail):', (await readerPage.locator('.hover-card').innerText()).replace(/\n+/g, ' | ').slice(0, 700));
  await readerPage.screenshot({ path: path.join(outDir, '25-sentence-detail-pinned.png') });

  // Save the word from the pinned card.
  await readerPage.locator('.hc-save-btn').click();
  await readerPage.waitForTimeout(350);
  console.log('Library badge:', await readerPage.locator('.tb-badge').innerText());
  console.log('Toast:', await readerPage.locator('.toast').innerText());
  await readerPage.screenshot({ path: path.join(outDir, '26-saved-toast.png') });

  // Hover a word-by-word row to test in-panel anchors.
  await readerPage.keyboard.press('Escape');
  await readerPage.waitForTimeout(200);
  const row = readerPage.locator('.wb-row', { hasText: 'より' }).first();
  // Use a row that definitely exists by text content instead (新曲 likely spoken for in the mock).
  const anyRow = readerPage.locator('.wb-row').nth(2);
  await anyRow.hover();
  await readerPage.waitForTimeout(800);
  console.log('Row hover card word:', await readerPage.locator('.hc-word').innerText());
  await readerPage.screenshot({ path: path.join(outDir, '27-row-hover.png') });

  // Back to overview.
  await readerPage.locator('.sentence-back').click();
  await readerPage.waitForTimeout(400);
  await readerPage.screenshot({ path: path.join(outDir, '28-overview-back.png') });

  // Open the library.
  await readerPage.getByRole('button', { name: 'Open your vocabulary library' }).click();
  await readerPage.waitForSelector('.library-item');
  await readerPage.waitForTimeout(300);
  await readerPage.screenshot({ path: path.join(outDir, '29-library.png') });
  console.log('Library item:', (await readerPage.locator('.library-item').first().innerText()).replace(/\n+/g, ' | '));
  await readerPage.getByRole('button', { name: 'Close library' }).click();
  await readerPage.waitForTimeout(250);

  // Paste another passage and let the mock analyse it automatically.
  await readerPage.getByRole('button', { name: /Edit text/i }).click();
  await readerPage.waitForSelector('.text-modal');
  await readerPage.screenshot({ path: path.join(outDir, '30-edit-modal.png') });
  const area = readerPage.locator('#text-input-area');
  await area.fill('彼女は駅前のカフェで友達と待ち合わせをしている。');
  await readerPage.getByRole('button', { name: /Update reading/i }).click();
  await readerPage.waitForSelector('.overview-content .translation-card', { timeout: 15000 });
  await readerPage.waitForTimeout(500);
  await readerPage.screenshot({ path: path.join(outDir, '31-new-passage.png') });
  console.log('New translation:', await readerPage.locator('.tc-translation').first().innerText());

  console.log('AI E2E complete.');
} catch (error) {
  if (readerPage && !readerPage.isClosed()) {
    try {
      console.log('READER STATE:', (await readerPage.locator('body').innerText()).replace(/\n+/g, ' | ').slice(0, 1600));
      await readerPage.screenshot({ path: path.join(outDir, '99-ai-failure.png') });
    } catch {}
  }
  console.error('AI E2E failed:', error);
  process.exitCode = 1;
} finally {
  await app.close().catch(() => undefined);
}
