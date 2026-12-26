// Local voice E2E: install flow (consent, cancel, full download from Hugging
// Face, checksum-verified install), voice/speed controls, synthesis + caching,
// word-card and sentence playback, remove, and the no-voice recovery flow.
// Requires the mock AI server (`node scripts/mock-ai.mjs`, port 8787) and a
// network connection; the first run downloads ~139 MB from Hugging Face.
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
const profileDir = path.join(root, '.scratch', 'test-profile-voice');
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
const errors = [];
try {
  page = await app.firstWindow();
  page.on('pageerror', (err) => {
    errors.push(err.message);
    console.log('[pageerror]', err.message);
  });
  page.on('console', (msg) => {
    if (msg.type() === 'error') console.log('[console.error]', msg.text());
  });
  await page.waitForSelector('.welcome', { timeout: 30000 });
  await page.waitForTimeout(400);
  // Mock AI so the sample's Sensei breakdown (and sentence audio button) exists.
  await page.evaluate(async () => {
    await window.miyo.updateSettings({ baseUrl: 'http://127.0.0.1:8787', model: 'deepseek-chat' });
    await window.miyo.setApiKey('sk-mock-key');
  });
  await page.waitForSelector('.status-chip.is-on', { timeout: 5000 });

  // Open Settings → Voice from welcome.
  await page.getByRole('button', { name: 'Open settings' }).click();
  await page.waitForSelector('.settings-modal', { timeout: 8000 });
  await page.getByRole('button', { name: 'Voice', exact: true }).click();
  await page.waitForSelector('.voice-tab', { timeout: 8000 });
  await page.waitForSelector('.voice-model-card', { timeout: 8000 });
  await page.waitForTimeout(400);
  const initial = (await page.locator('.voice-tab').innerText()).replace(/\n+/g, ' | ');
  log('Voice initial:', initial.slice(0, 420));
  if (!/No voice installed yet/i.test(initial)) throw new Error('Expected empty voice state');
  if (!/OpenRAIL-M/i.test(initial)) throw new Error('License not shown in model browser');
  if (!/Suptone/i.test(initial)) throw new Error('Attribution not shown in model browser');
  await page.screenshot({ path: path.join(outDir, 'voice-01-empty.png') });

  const ttsState = () => page.evaluate(async () => window.miyo.getTtsState());
  log('Initial TTS state:', JSON.stringify(await ttsState()).slice(0, 320));

  // Install → consent → attempt, cancel if still running.
  const clickInstall = async () => {
    await page.locator('.voice-model-card .btn-primary', { hasText: 'Install' }).first().click();
    await page.waitForSelector('.voice-consent', { timeout: 5000 });
    await page.waitForTimeout(200);
  };
  await clickInstall();
  const consentText = (await page.locator('.voice-consent').innerText()).replace(/\n+/g, ' | ');
  log('Consent:', consentText.slice(0, 320));
  if (!/Before installing/i.test(consentText)) throw new Error('Consent step missing');
  await page.screenshot({ path: path.join(outDir, 'voice-02-consent.png') });
  await page.locator('.voice-consent .btn-primary').click();
  await page.waitForSelector('.voice-install-progress', { timeout: 15000 });
  await page.waitForTimeout(900);
  await page.screenshot({ path: path.join(outDir, 'voice-03-progress.png') });
  const cancelBtn = page.locator('.voice-install-progress .btn', { hasText: 'Cancel' });
  let cancelled = false;
  if ((await cancelBtn.count()) > 0) {
    await cancelBtn.click();
    await page.waitForFunction(
      () => !document.querySelector('.voice-install-progress'),
      null,
      { timeout: 30000 },
    );
    await page.waitForTimeout(400);
    let state = await ttsState();
    log('After cancel:', state.models[0]?.status, 'installed', state.models[0]?.installed);
    if (state.models[0]?.installed) {
      log('Install finished before cancel could take effect; continuing with installed model.');
    } else {
      cancelled = true;
      const txt = (await page.locator('.voice-tab').innerText()).replace(/\n+/g, ' | ');
      if (/Downloading model/.test(txt)) throw new Error('Install UI stuck after cancel');
      if (/cancel/i.test(await page.locator('.voice-model-error').innerText().catch(() => ''))) {
        throw new Error('Cancel surfaced as an error');
      }
      if (!/No voice installed yet/i.test(txt)) throw new Error('Voice state did not return to empty after cancel');
    }
  }
  log('Cancelled download path tested:', cancelled);

  // Full install if not already installed.
  let state = await ttsState();
  if (!state.models[0]?.installed) {
    if ((await page.locator('.voice-consent').count()) === 0) await clickInstall();
    await page.locator('.voice-consent .btn-primary').click();
    await page.waitForSelector('.voice-control-card', { timeout: 240000 });
    state = await ttsState();
  }
  if (!state.models[0]?.installed || state.activeModelId !== 'supertonic-3-ja') {
    throw new Error('Model was not installed/activated: ' + JSON.stringify(state).slice(0, 400));
  }
  log('Installed state:', {
    installed: state.models[0].installed,
    active: state.activeModelId,
    speakers: state.models[0].speakers.length,
    dirSize: state.models[0].installedBytes,
  });
  const modelDir = path.join(profileDir, 'tts', 'models', 'supertonic-3-ja');
  log('Files on disk:', fs.readdirSync(modelDir).sort().join(', '));
  if (!fs.existsSync(path.join(modelDir, 'LICENSE-openrail.txt'))) throw new Error('OpenRAIL-M license not saved with model');
  if (!fs.existsSync(path.join(modelDir, 'manifest.json'))) throw new Error('Manifest missing');
  await page.waitForTimeout(600);
  await page.screenshot({ path: path.join(outDir, 'voice-04-installed.png') });

  // Direct synthesis: verify WAV + trimmed duration.
  const direct = await page.evaluate(async () => window.miyo.speak({ text: '推し' }));
  if (!direct.ok || !direct.audioBase64) throw new Error('Direct speak failed: ' + JSON.stringify(direct));
  const wav = Buffer.from(direct.audioBase64, 'base64');
  const sampleRate = wav.readUInt32LE(24);
  const dataBytes = wav.readUInt32LE(40);
  log('Direct speak:', {
    bytes: wav.length,
    riff: wav.toString('ascii', 0, 4),
    sampleRate,
    durationSec: +(dataBytes / 2 / sampleRate).toFixed(2),
    trimmedMs: direct.durationMs,
    mime: direct.mime,
  });
  if (wav.toString('ascii', 0, 4) !== 'RIFF' || sampleRate !== 44100) throw new Error('Unexpected WAV format');
  if (!(direct.durationMs > 150 && direct.durationMs < 1800)) throw new Error('Unexpected trimmed duration: ' + direct.durationMs);
  // Cached second call should be fast and flagged.
  const t0 = Date.now();
  const cachedRes = await page.evaluate(async () => window.miyo.speak({ text: '推し' }));
  log('Cached speak ms:', Date.now() - t0, 'cached:', cachedRes.cached);
  if (!cachedRes.cached) throw new Error('Expected cached speech result');

  // Whole-passage support: a text longer than the old 600-char per-request cap
  // must still synthesize in one go (Supertonic splits it into sentence chunks).
  const longText = '今日はちょっと疲れた。でも、推しの新曲を聴いたら元気が出た！明日も頑張ろう。'.repeat(16);
  const longT0 = Date.now();
  const longRes = await page.evaluate(async (text) => window.miyo.speak({ text }), longText);
  const longWav = Buffer.from(longRes.audioBase64 ?? '', 'base64');
  const longRate = longWav.length > 44 ? longWav.readUInt32LE(24) : 0;
  const longData = longWav.length > 44 ? longWav.readUInt32LE(40) : 0;
  const longDurationSec = +(longData / 2 / (longRate || 1)).toFixed(2);
  log('Long passage speak:', {
    chars: longText.length,
    ms: Date.now() - longT0,
    bytes: longWav.length,
    sampleRate: longRate,
    durationSec: longDurationSec,
    cached: longRes.cached,
  });
  if (!longRes.ok || !longRes.audioBase64) {
    throw new Error('Whole-passage synthesis failed: ' + JSON.stringify(longRes).slice(0, 240));
  }
  if (longRate !== 44100 || longDurationSec < 20) {
    throw new Error('Whole-passage audio unexpected: rate=' + longRate + ' duration=' + longDurationSec);
  }

  // Voice / speed controls.
  await page.locator('#tts-speaker').selectOption('6');
  await page.waitForTimeout(400);
  const bootAfterSpeaker = await page.evaluate(async () => (await window.miyo.getBootstrap()).settings);
  if (bootAfterSpeaker.ttsSpeaker !== 6) throw new Error('Speaker setting not persisted');
  await page.locator('#tts-speed').evaluate((el) => {
    const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set;
    setter.call(el, '1.2');
    el.dispatchEvent(new Event('input', { bubbles: true }));
    el.dispatchEvent(new Event('change', { bubbles: true }));
  });
  await page.waitForTimeout(600);
  const bootAfterSpeed = await page.evaluate(async () => (await window.miyo.getBootstrap()).settings);
  log('Settings after controls:', { speaker: bootAfterSpeed.ttsSpeaker, speed: bootAfterSpeed.ttsSpeed });
  if (Math.abs(bootAfterSpeed.ttsSpeed - 1.2) > 0.001) throw new Error('Speed setting not persisted');

  // UI test voice.
  const testBtn = page.locator('.voice-test-row .speak-btn');
  await testBtn.click();
  await page.waitForSelector('.voice-test-row .speak-btn[aria-label="Stop audio"]', { timeout: 20000 });
  await page.waitForTimeout(700);
  await page.screenshot({ path: path.join(outDir, 'voice-05-testing.png') });
  await testBtn.click();
  await page.waitForTimeout(400);
  const voiceError = await page.locator('.voice-test-row').locator('..').locator('.settings-form-error').innerText().catch(() => '');
  if (voiceError.trim()) throw new Error('Voice test showed error: ' + voiceError);
  log('Test voice playback started and stopped.');

  // Reset to a natural voice/speed for card tests.
  await page.locator('#tts-speaker').selectOption('0');
  await page.locator('#tts-speed').evaluate((el) => {
    const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set;
    setter.call(el, '1');
    el.dispatchEvent(new Event('input', { bubbles: true }));
    el.dispatchEvent(new Event('change', { bubbles: true }));
  });
  await page.waitForTimeout(500);

  // Close settings; open sample.
  await page.keyboard.press('Escape');
  await page.waitForSelector('.settings-modal', { state: 'detached', timeout: 5000 });
  await page.getByRole('button', { name: /Try a sample passage/i }).click();
  await page.waitForSelector('.reader-split', { timeout: 15000 });
  await page.waitForTimeout(800);
  await page.mouse.move(6, 6);
  await page.waitForTimeout(300);

  // Hover 推し, play word audio from the card.
  const oshi = page.locator('.token', { hasText: /^推し$/ }).first();
  const box = await oshi.boundingBox();
  if (!box) throw new Error('No 推し token');
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.waitForSelector('.hover-card.is-ready', { timeout: 6000 });
  await page.waitForTimeout(400);
  if ((await page.locator('.hover-card .hc-sentence-audio').count()) !== 0) {
    throw new Error('Per-sentence audio should not be offered in the word card');
  }
  if ((await page.locator('.sentence-row .speak-btn').count()) !== 0) {
    throw new Error('Per-sentence audio should not be attached to every sentence row');
  }
  const speakBtn = page.locator('.hover-card .hc-head-actions .speak-btn');
  await speakBtn.click();
  await page.waitForSelector('.hover-card .hc-head-actions .speak-btn[aria-label="Stop audio"]', { timeout: 20000 });
  await page.waitForTimeout(600);
  await page.screenshot({ path: path.join(outDir, 'voice-06-word-audio.png') });
  await speakBtn.click();
  await page.waitForTimeout(400);
  // No error toast should appear.
  const toastText = await page.locator('.toast').allInnerTexts().catch(() => []);
  if (toastText.some((t) => /could not|failed|error/i.test(t))) throw new Error('Word audio error toast: ' + toastText.join(' | ').slice(0, 200));

  await page.locator('.hover-card .hc-close').click();
  await page.waitForTimeout(300);

  // Left pane: no audio on every sentence — one small speaker at the end plays
  // the entire passage.
  if ((await page.locator('.reading-text .speak-btn').count()) !== 0) {
    throw new Error('Reading text should not have a speaker after every sentence');
  }
  const wholeBtn = page.locator('.reading-after .reading-listen');
  const wholeLabel = (await wholeBtn.getAttribute('aria-label')) ?? '';
  log('Whole-passage button:', wholeLabel);
  if (!/Hear the whole passage/i.test(wholeLabel)) {
    throw new Error('Whole-passage speaker icon missing/unclear: ' + wholeLabel);
  }
  if ((await wholeBtn.innerText()).trim() !== '') {
    throw new Error('Whole-passage control should be a small icon, not a labeled pill');
  }
  await wholeBtn.click();
  await page.waitForSelector('.reading-after .reading-listen[aria-label="Stop audio"]', {
    timeout: 30000,
  });
  await page.waitForTimeout(700);
  if ((await page.locator('.sentence-view').count()) !== 0) {
    throw new Error('Playing the whole passage opened a sentence breakdown');
  }
  if ((await page.locator('.sentence.is-selected').count()) !== 0) {
    throw new Error('Playing the whole passage selected a sentence');
  }
  await page.screenshot({ path: path.join(outDir, 'voice-07-whole-passage.png') });
  await wholeBtn.click();
  await page.waitForSelector('.sentence-row', { timeout: 5000 });
  await page.waitForTimeout(400);

  // Single-sentence audio lives on the right, only after explicitly opening a
  // sentence under SENTENCE BY SENTENCE.
  const row = page.locator('.sentence-row').nth(1);
  await row.click();
  await page.waitForSelector('.sentence-focus', { timeout: 12000 });
  const sentenceBtn = page.locator('.sentence-nav-right .speak-btn');
  const breakdownSpeakText = (await sentenceBtn.innerText()).replace(/\s+/g, ' ').trim();
  if (!/Hear sentence/i.test(breakdownSpeakText)) throw new Error('Breakdown sentence button missing/unclear');
  await sentenceBtn.click();
  await page.waitForSelector('.sentence-nav-right .speak-btn[aria-label="Stop audio"]', { timeout: 25000 });
  await page.waitForTimeout(700);
  await page.screenshot({ path: path.join(outDir, 'voice-07-sentence-audio.png') });
  await sentenceBtn.click();
  await page.waitForTimeout(300);

  // Back to settings → remove model (two-step).
  await page.getByRole('button', { name: 'Open settings' }).click();
  await page.waitForSelector('.settings-modal', { timeout: 8000 });
  await page.getByRole('button', { name: 'Voice', exact: true }).click();
  await page.waitForSelector('.voice-control-card', { timeout: 8000 });
  await page.waitForTimeout(300);
  await page.locator('.voice-model-actions .voice-remove').click();
  await page.waitForSelector('.voice-confirm', { timeout: 5000 });
  await page.screenshot({ path: path.join(outDir, 'voice-08-remove-confirm.png') });
  await page.locator('.voice-confirm .btn-danger').click();
  await page.waitForSelector('.voice-model-actions .btn-primary', { timeout: 15000 });
  await page.waitForTimeout(600);
  state = await ttsState();
  log('After remove:', { installed: state.models[0].installed, active: state.activeModelId, status: state.models[0].status });
  if (state.models[0].installed || state.activeModelId) throw new Error('Model still installed/active after remove');
  if (fs.existsSync(modelDir)) throw new Error('Model directory still on disk after remove');
  const bootAfterRemove = await page.evaluate(async () => (await window.miyo.getBootstrap()).settings);
  log('Settings after remove:', { ttsModel: bootAfterRemove.ttsModel, ttsSpeaker: bootAfterRemove.ttsSpeaker });
  if (bootAfterRemove.ttsModel) throw new Error('ttsModel setting not cleared after remove');

  // No-voice flow: card speaker → toast + Voice settings opens.
  await page.keyboard.press('Escape');
  await page.waitForSelector('.settings-modal', { state: 'detached', timeout: 5000 });
  await page.mouse.move(6, 6);
  await page.waitForTimeout(400);
  const oshi2 = page.locator('.token', { hasText: /^推し$/ }).first();
  const box2 = await oshi2.boundingBox();
  if (!box2) throw new Error('No 推し token after remove');
  await page.mouse.move(box2.x + box2.width / 2, box2.y + box2.height / 2);
  await page.waitForSelector('.hover-card.is-ready', { timeout: 6000 });
  await page.waitForTimeout(300);
  await page.locator('.hover-card .hc-head-actions .speak-btn').click();
  await page.waitForSelector('.settings-modal', { timeout: 8000 });
  await page.waitForTimeout(700);
  const navActive = await page.locator('.settings-nav-item.is-active').innerText();
  const toast = (await page.locator('.toast').allInnerTexts()).join(' | ');
  log('No-voice flow:', { navActive: navActive.trim(), toast: toast.replace(/\n+/g, ' ').slice(0, 200) });
  if (!/Voice/i.test(navActive)) throw new Error('No-voice click did not open Voice settings');
  if (!/voice|audio/i.test(toast)) throw new Error('No-voice toast missing: ' + toast);
  await page.screenshot({ path: path.join(outDir, 'voice-09-no-voice.png') });

  if (errors.length) throw new Error('Page errors: ' + errors.join(' | '));
  log('VOICE_OK');
} finally {
  await app.close().catch(() => undefined);
}
