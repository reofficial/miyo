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

function fail(message) {
  throw new Error(message);
}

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

  // Settings → Sensei: provider-specific model lists, then a custom mock provider.
  await readerPage.getByRole('button', { name: 'Open settings' }).click();
  await readerPage.waitForSelector('.settings-modal');
  await readerPage.getByRole('button', { name: 'Sensei', exact: true }).click();
  await readerPage.waitForTimeout(300);

  const providerSelect = readerPage.locator('#ai-provider');
  if ((await providerSelect.inputValue()) !== 'deepseek') fail('Default provider should be DeepSeek');
  const deepseekModels = await readerPage.locator('#ai-model option').allTextContents();
  console.log('DeepSeek models:', deepseekModels.join(' | '));
  if (!deepseekModels.some((t) => t.includes('DeepSeek Chat'))) fail('DeepSeek model list missing DeepSeek Chat');
  if (deepseekModels.some((t) => t.includes('GPT-4.1'))) fail('DeepSeek model list leaked OpenAI models');

  await providerSelect.selectOption('openai');
  await readerPage.waitForTimeout(250);
  const openaiModels = await readerPage.locator('#ai-model option').allTextContents();
  const openaiDefault = await readerPage.locator('#ai-model').inputValue();
  console.log('OpenAI models:', openaiModels.join(' | '));
  if (openaiDefault !== 'gpt-4.1-mini') fail(`OpenAI default model should be gpt-4.1-mini, got ${openaiDefault}`);
  if (openaiModels.some((t) => t.includes('DeepSeek'))) fail('OpenAI model list leaked DeepSeek models');

  await providerSelect.selectOption('openrouter');
  await readerPage.waitForTimeout(250);
  const openrouterModels = await readerPage.locator('#ai-model option').allTextContents();
  console.log('OpenRouter models:', openrouterModels.join(' | '));
  if (!openrouterModels.some((t) => t.includes('OpenRouter Auto'))) fail('OpenRouter model list missing Auto');

  // The mock server speaks the OpenAI protocol; exercise the Custom provider path.
  await providerSelect.selectOption('custom');
  await readerPage.waitForTimeout(250);
  await readerPage.locator('#ai-base-url').fill('http://127.0.0.1:8787/');
  await readerPage.locator('#ai-model').fill('deepseek-chat');
  await readerPage.locator('#ai-key').fill('sk-mock-key');
  await readerPage.getByRole('button', { name: /Test connection/i }).click();
  await readerPage.waitForSelector('.test-result.is-ok', { timeout: 15000 });
  console.log('UI test result:', await readerPage.locator('.test-result').innerText());
  console.log('Key hint shown:', await readerPage.locator('#ai-key').getAttribute('placeholder'));
  await readerPage.waitForTimeout(250);
  await readerPage.screenshot({ path: path.join(outDir, '60-settings-entered.png') });
  await readerPage.keyboard.press('Escape');
  await readerPage.waitForTimeout(350);
  console.log('Welcome status:', (await readerPage.locator('.welcome-status').innerText()).replace(/\n+/g, ' | '));

  const configPath = path.join(profileDir, 'config.json');
  if (fs.existsSync(configPath)) {
    const cfg = JSON.parse(fs.readFileSync(configPath, 'utf8'));
    console.log('Config keys:', Object.keys(cfg));
    console.log(
      'Stored provider:',
      cfg.provider,
      '| baseUrl:',
      cfg.baseUrl,
      '| model:',
      cfg.model,
      '| encrypted providers:',
      Object.keys(cfg.encryptedApiKeys || {}).join(','),
      '| plain keys:',
      Object.keys(cfg.plainApiKeys || {}).join(',') || 'none',
    );
    if (cfg.provider !== 'custom' || cfg.baseUrl !== 'http://127.0.0.1:8787') fail('Custom provider did not persist');
    if (!cfg.encryptedApiKeys?.custom) fail('Custom key was not stored encrypted');
    if (cfg.encryptedApiKey || cfg.plainApiKey) fail('Legacy single-key fields should not be written');
  } else {
    fail('Config file missing at ' + configPath);
  }

  // Swap to a bad key, then open the sample: Sensei should show an auth error.
  await readerPage.evaluate(async () => {
    await window.miyo.setApiKey('sk-bad');
  });
  await readerPage.waitForTimeout(200);
  await readerPage.getByRole('button', { name: /Try a sample passage/i }).click();
  await readerPage.waitForSelector('.reader-split', { timeout: 15000 });
  await readerPage.waitForSelector('.sensei-error', { timeout: 15000 });
  const authText = (await readerPage.locator('.sensei-error').innerText()).replace(/\n+/g, ' | ');
  console.log('Auth error card:', authText);
  if (!/rejected the API key/i.test(authText)) fail('Auth error copy should explain the API key was rejected');
  await readerPage.screenshot({ path: path.join(outDir, '61-auth-error.png') });

  // Recover: Check Settings -> paste a good key -> Save -> Try again.
  await readerPage.getByRole('button', { name: 'Check Settings' }).click();
  await readerPage.waitForSelector('.settings-modal');
  await readerPage.locator('#ai-key').fill('sk-mock-key');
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
  await readerPage.locator('#ai-key').fill('sk-bad');
  await readerPage.getByRole('button', { name: /Test connection/i }).click();
  await readerPage.waitForSelector('.test-result.is-error', { timeout: 15000 });
  console.log('Bad-key test result:', await readerPage.locator('.test-result').innerText());
  await readerPage.screenshot({ path: path.join(outDir, '63-test-fail.png') });
  // Restore the good key for any later session resume.
  await readerPage.locator('#ai-key').fill('sk-mock-key');
  await readerPage.getByRole('button', { name: /Save changes/i }).click();
  await readerPage.waitForTimeout(350);

  // Switch to a built-in provider/model: the saved custom key must stay with Custom.
  await readerPage.locator('#ai-provider').selectOption('openai');
  await readerPage.waitForTimeout(250);
  await readerPage.locator('#ai-model').selectOption('gpt-4.1');
  await readerPage.getByRole('button', { name: /Save changes/i }).click();
  await readerPage.waitForTimeout(450);
  await readerPage.screenshot({ path: path.join(outDir, '64-openai-selected.png') });
  await readerPage.keyboard.press('Escape');
  await readerPage.waitForTimeout(350);
  const afterSwitch = JSON.parse(fs.readFileSync(configPath, 'utf8'));
  console.log(
    'Provider switch persisted:',
    afterSwitch.provider,
    afterSwitch.baseUrl,
    afterSwitch.model,
    '| custom key retained:',
    !!afterSwitch.encryptedApiKeys?.custom,
  );
  if (afterSwitch.provider !== 'openai' || afterSwitch.baseUrl !== 'https://api.openai.com/v1') {
    fail('Provider switch to OpenAI did not persist its endpoint');
  }
  if (afterSwitch.model !== 'gpt-4.1') fail('OpenAI model selection did not persist');
  if (!afterSwitch.encryptedApiKeys?.custom) fail('Custom key was lost when switching provider');
  if (afterSwitch.encryptedApiKeys?.openai) fail('OpenAI key should not exist yet');

  // Reopen Settings to confirm provider/model selection and key state survive a round trip.
  await readerPage.getByRole('button', { name: 'Open settings' }).click();
  await readerPage.waitForSelector('.settings-modal');
  await readerPage.getByRole('button', { name: 'Sensei', exact: true }).click();
  await readerPage.waitForTimeout(300);
  const reopenedProvider = await readerPage.locator('#ai-provider').inputValue();
  const reopenedModel = await readerPage.locator('#ai-model').inputValue();
  const reopenedPlaceholder = await readerPage.locator('#ai-key').getAttribute('placeholder');
  console.log('Reopened settings:', reopenedProvider, reopenedModel, '| key placeholder:', reopenedPlaceholder);
  if (reopenedProvider !== 'openai' || reopenedModel !== 'gpt-4.1') fail('Provider/model selection did not survive reopen');
  if (!/Paste your API key/i.test(reopenedPlaceholder || '')) {
    fail('OpenAI should show no saved key yet');
  }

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
