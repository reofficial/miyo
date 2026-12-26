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
const profileDir = path.join(root, '.scratch', 'test-profile-manual');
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
  await page.waitForTimeout(400);

  // Empty library state.
  await page.getByRole('button', { name: 'Open your vocabulary library' }).click();
  await page.waitForSelector('.library-empty');
  await page.waitForTimeout(250);
  await page.screenshot({ path: path.join(outDir, '80-library-empty.png') });
  console.log('Empty library:', (await page.locator('.library-empty').innerText()).replace(/\n+/g, ' | ').slice(0, 160));
  await page.getByRole('button', { name: 'Back to reading' }).click();
  await page.waitForTimeout(250);

  // Paste text with two paragraphs via the modal and submit with Ctrl+Enter.
  await page.getByRole('button', { name: /Paste text/i }).click();
  await page.waitForSelector('.text-modal');
  await page.waitForTimeout(250);
  await page.screenshot({ path: path.join(outDir, '81-paste-modal.png') });
  await page.locator('#text-input-area').fill('図書館で本を借りた。\n\n明日は友達と映画を見に行く。');
  await page.locator('#text-input-area').press('Control+Enter');
  await page.waitForSelector('.reader-split', { timeout: 15000 });
  await page.waitForTimeout(500);
  console.log('Paragraph count:', await page.locator('.reading-paragraph').count(), 'sentence count:', await page.locator('.sentence').count(), 'source:', await page.locator('.reading-source').innerText());
  await page.screenshot({ path: path.join(outDir, '82-manual-reader.png') });

  async function saveWord(word) {
    const token = page.locator('.token', { hasText: new RegExp(`^${word}$`) }).first();
    await token.hover();
    await page.waitForSelector('.hover-card.is-ready');
    await page.waitForFunction(() => {
      const card = document.querySelector('.hover-card');
      return card && !card.querySelector('.hc-save-btn')?.hasAttribute('disabled') && !card.querySelector('.hc-dict-loading');
    }, { timeout: 12000 });
    await page.waitForTimeout(150);
    console.log(`Card for ${word}:`, (await page.locator('.hover-card').innerText()).replace(/\n+/g, ' | ').slice(0, 240));
    await page.locator('.hc-save-btn').click();
    await page.waitForTimeout(250);
    // Move away to let the card close, then close it if it was pinned.
    await page.keyboard.press('Escape');
    await page.mouse.move(700, 700);
    await page.waitForTimeout(300);
  }

  await saveWord('図書館');
  await saveWord('友達');
  await saveWord('映画');
  console.log('Library badge:', await page.locator('.tb-badge').innerText());
  await page.screenshot({ path: path.join(outDir, '83-three-saved.png') });

  // Library: search, select, remove.
  await page.getByRole('button', { name: 'Open your vocabulary library' }).click();
  await page.waitForSelector('.library-item');
  await page.waitForTimeout(300);
  console.log('Library items before search:', await page.locator('.library-item').count());
  await page.locator('.library-search input').fill('映画');
  await page.waitForTimeout(300);
  console.log('Library items matching 映画:', await page.locator('.library-item').count());
  await page.waitForTimeout(200);
  await page.screenshot({ path: path.join(outDir, '84-library-search.png') });
  await page.locator('.library-remove-btn').click();
  await page.waitForTimeout(400);
  console.log('After remove:', await page.locator('.library-item').count(), 'items;', (await page.locator('.library-detail').innerText()).replace(/\n+/g, ' | ').slice(0, 140));
  // Clear search via the sidebar link.
  await page.getByRole('button', { name: 'Clear search' }).first().click();
  await page.waitForTimeout(300);
  console.log('Library items after clearing search:', await page.locator('.library-item').count());
  await page.getByRole('button', { name: 'Close library' }).click();
  await page.waitForTimeout(250);

  // Invalid edit: punctuation-only text should be rejected inline.
  await page.getByRole('button', { name: /Edit text/i }).click();
  await page.waitForSelector('.text-modal');
  await page.locator('#text-input-area').fill('。。。！？');
  await page.getByRole('button', { name: /Update reading/i }).click();
  await page.waitForSelector('.text-editor-error', { timeout: 6000 });
  console.log('Edit validation error:', await page.locator('.text-editor-error').innerText());
  await page.screenshot({ path: path.join(outDir, '85-edit-validation.png') });
  await page.keyboard.press('Escape');
  await page.waitForTimeout(200);
  console.log('Reader still shows original text:', (await page.locator('.reading-text').innerText()).replace(/\n+/g, ' | '));

  // Fit the window to the minimum size and check the layout.
  await app.evaluate(({ BrowserWindow }) => {
    const win = BrowserWindow.getAllWindows().find((w) => w.getTitle().includes('Japanese Reader'));
    if (win) win.setBounds({ ...win.getBounds(), width: 800, height: 600 });
  });
  await page.waitForTimeout(500);
  console.log('Small viewport:', await page.evaluate(() => ({ w: innerWidth, h: innerHeight })));
  await page.screenshot({ path: path.join(outDir, '86-small-window.png') });

  console.log('Manual/library E2E complete.');
} catch (error) {
  if (page && !page.isClosed()) {
    try {
      console.log('STATE:', (await page.locator('body').innerText()).replace(/\n+/g, ' | ').slice(0, 1400));
      await page.screenshot({ path: path.join(outDir, '97-manual-failure.png') });
    } catch {}
  }
  console.error('Manual/library E2E failed:', error);
  process.exitCode = 1;
} finally {
  await app.close().catch(() => undefined);
}
