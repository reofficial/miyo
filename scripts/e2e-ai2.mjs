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
const profileDir = path.join(root, '.scratch', 'test-profile-ai2');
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
  readerPage.on('pageerror', (err) => console.log('[pageerror]', err.message));
  await readerPage.waitForSelector('.welcome', { timeout: 30000 });
  await readerPage.waitForTimeout(500);

  // Configure everything through the settings UI: base URL, model, key, then test.
  await readerPage.getByRole('button', { name: 'Open settings' }).click();
  await readerPage.waitForSelector('.settings-modal');
  await readerPage.getByRole('button', { name: /Advanced connection/i }).click();
  await readerPage.locator('#base-url').fill('http://127.0.0.1:8787/');
  await readerPage.locator('#model-name').fill('deepseek-chat');
  await readerPage.locator('#deepseek-key').fill('sk-mock-key');
  await readerPage.getByRole('button', { name: /Test connection/i }).click();
  await readerPage.waitForSelector('.test-result.is-ok', { timeout: 15000 });
  console.log('UI test result:', await readerPage.locator('.test-result').innerText());
  console.log('Key hint shown:', await readerPage.locator('#deepseek-key').getAttribute('placeholder'));
  await readerPage.waitForTimeout(250);
  await readerPage.screenshot({ path: path.join(outDir, '60-settings-entered.png') });
  await readerPage.keyboard.press('Escape');
  await readerPage.waitForTimeout(350);
  console.log('Welcome status:', (await readerPage.locator('.welcome-status').innerText()).replace(/\n+/g, ' | '));

  const configPath = path.join(profileDir, 'config.json');
  if (fs.existsSync(configPath)) {
    const cfg = JSON.parse(fs.readFileSync(configPath, 'utf8'));
    console.log('Config keys:', Object.keys(cfg));
    console.log('Stored key encrypted:', !!cfg.encryptedApiKey, 'plain key present:', !!cfg.plainApiKey, 'baseUrl:', cfg.baseUrl, 'model:', cfg.model);
  } else {
    console.log('Config file not at', configPath);
  }

  // Swap to a bad key, then open the sample: Sensei should show an auth error.
  await readerPage.evaluate(async () => {
    await window.yomu.setApiKey('sk-bad');
  });
  await readerPage.waitForTimeout(200);
  await readerPage.getByRole('button', { name: /Try a sample passage/i }).click();
  await readerPage.waitForSelector('.reader-split', { timeout: 15000 });
  await readerPage.waitForSelector('.sensei-error', { timeout: 15000 });
  console.log('Auth error card:', (await readerPage.locator('.sensei-error').innerText()).replace(/\n+/g, ' | '));
  await readerPage.screenshot({ path: path.join(outDir, '61-auth-error.png') });

  // Recover: Check Settings -> paste a good key -> Save -> Try again.
  await readerPage.getByRole('button', { name: 'Check Settings' }).click();
  await readerPage.waitForSelector('.settings-modal');
  await readerPage.locator('#deepseek-key').fill('sk-mock-key');
  await readerPage.getByRole('button', { name: /Save changes/i }).click();
  await readerPage.waitForTimeout(450);
  await readerPage.keyboard.press('Escape');
  await readerPage.waitForTimeout(300);
  await readerPage.getByRole('button', { name: /Try again/i }).click();
  await readerPage.waitForSelector('.overview-content .translation-card', { timeout: 15000 });
  await readerPage.waitForTimeout(300);
  console.log('Recovered overview:', await readerPage.locator('.tc-translation').first().innerText());
  await readerPage.screenshot({ path: path.join(outDir, '62-auth-recovered.png') });

  // Test the "Test connection" failure message with a bad key in the UI as well.
  await readerPage.getByRole('button', { name: 'Open settings' }).click();
  await readerPage.waitForSelector('.settings-modal');
  await readerPage.locator('#deepseek-key').fill('sk-bad');
  await readerPage.getByRole('button', { name: /Test connection/i }).click();
  await readerPage.waitForSelector('.test-result.is-error', { timeout: 15000 });
  console.log('Bad-key test result:', await readerPage.locator('.test-result').innerText());
  await readerPage.screenshot({ path: path.join(outDir, '63-test-fail.png') });
  // Restore the good key for any later session resume.
  await readerPage.locator('#deepseek-key').fill('sk-mock-key');
  await readerPage.getByRole('button', { name: /Save changes/i }).click();
  await readerPage.waitForTimeout(350);
  await readerPage.keyboard.press('Escape');

  console.log('AI settings E2E complete.');
} catch (error) {
  if (readerPage && !readerPage.isClosed()) {
    try {
      console.log('READER STATE:', (await readerPage.locator('body').innerText()).replace(/\n+/g, ' | ').slice(0, 1600));
      await readerPage.screenshot({ path: path.join(outDir, '98-ai2-failure.png') });
    } catch {}
  }
  console.error('AI settings E2E failed:', error);
  process.exitCode = 1;
} finally {
  await app.close().catch(() => undefined);
}
