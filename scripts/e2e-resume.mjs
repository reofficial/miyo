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
const profileDir = path.join(root, '.scratch', 'test-profile-resume');
fs.rmSync(profileDir, { recursive: true, force: true });
const env = { ...process.env };
delete env.ELECTRON_RUN_AS_NODE;
delete env.ELECTRON_ENABLE_LOGGING;

async function launch() {
  const app = await electron.launch({
    executablePath: electronPath,
    args: ['.', '--user-data-dir=' + profileDir],
    cwd: root,
    env,
  });
  const page = await app.firstWindow();
  page.on('pageerror', (err) => console.log('[pageerror]', err.message));
  return { app, page };
}

let first = null;
let second = null;
try {
  first = await launch();
  await first.page.waitForSelector('.welcome', { timeout: 30000 });
  await first.page.evaluate(async () => {
    await window.miyo.updateSettings({ baseUrl: 'http://127.0.0.1:8787', model: 'deepseek-chat' });
    await window.miyo.setApiKey('sk-mock-key');
  });
  await first.page.waitForTimeout(250);
  await first.page.getByRole('button', { name: /Try a sample passage/i }).click();
  await first.page.waitForSelector('.overview-content .translation-card', { timeout: 15000 });
  await first.page.locator('.sentence-row').first().click();
  await first.page.waitForSelector('.wb-row', { timeout: 15000 });
  await first.page.waitForTimeout(1000);
  const saved = await first.page.evaluate(() => {
    const raw = localStorage.getItem('miyo.lastSession.v1');
    if (!raw) return null;
    const data = JSON.parse(raw);
    return { text: data.text, hasOverview: !!data.overview, detailKeys: Object.keys(data.details || {}), selected: data.selectedSentence };
  });
  console.log('Persisted last session:', saved);
  await first.page.screenshot({ path: path.join(outDir, '70-before-close.png') });
  await first.app.close();
  first = null;

  second = await launch();
  await second.page.waitForSelector('.welcome', { timeout: 30000 });
  await second.page.waitForTimeout(500);
  const resumeButton = second.page.getByRole('button', { name: /Resume last reading/i });
  console.log('Resume button count:', await resumeButton.count());
  if (!(await resumeButton.count())) throw new Error('Resume button missing after restart');
  await second.page.screenshot({ path: path.join(outDir, '71-welcome-resume.png') });
  await resumeButton.click();
  await second.page.waitForSelector('.reader-split', { timeout: 15000 });
  await second.page.waitForTimeout(500);
  console.log('Resumed into sentence view:', await second.page.locator('.sentence-view').count());
  await second.page.waitForSelector('.sentence-view .tc-translation', { timeout: 6000 });
  console.log('Restored sentence translation:', await second.page.locator('.sentence-view .tc-translation').innerText());
  console.log('Restored word rows:', await second.page.locator('.wb-row').count());
  await second.page.waitForTimeout(250);
  await second.page.screenshot({ path: path.join(outDir, '72-resumed-sentence.png') });
  // Back to the overview — translation should be restored without a network wait.
  await second.page.locator('.sentence-back').click();
  await second.page.waitForSelector('.overview-content .translation-card', { timeout: 5000 });
  console.log('Restored overview translation:', await second.page.locator('.tc-translation').first().innerText());
  await second.page.waitForTimeout(250);
  await second.page.screenshot({ path: path.join(outDir, '73-resumed-overview.png') });
  // Opening a sentence with restored details should render instantly.
  const started = Date.now();
  await second.page.locator('.sentence-row').first().click();
  await second.page.waitForSelector('.sentence-view .wb-row', { timeout: 6000 });
  console.log('Restored sentence detail opened in ms:', Date.now() - started);
  console.log('Resume E2E complete.');
} catch (error) {
  console.error('Resume E2E failed:', error);
  process.exitCode = 1;
} finally {
  if (first) await first.app.close().catch(() => undefined);
  if (second) await second.app.close().catch(() => undefined);
}
