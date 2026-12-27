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
const profileDir = path.join(root, '.scratch', 'test-profile-ocr');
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

const readerPage = await app.firstWindow();
readerPage.on('console', (msg) => {
  if (msg.type() === 'error') console.log('[reader error]', msg.text());
});
readerPage.on('pageerror', (err) => console.log('[reader pageerror]', err.message));
await readerPage.waitForSelector('.welcome', { timeout: 30000 });
await readerPage.waitForTimeout(600);

const primary = await app.evaluate(({ screen }) => {
  const display = screen.getPrimaryDisplay();
  return { id: display.id, bounds: display.bounds, size: display.size, scaleFactor: display.scaleFactor, displays: screen.getAllDisplays().length };
});
console.log('Primary display:', primary);

const sampleHtml = `<!doctype html><html><head><meta charset="utf-8"><style>
  html,body { margin:0; padding:0; background:#ffffff; color:#111111; font-family:'Yu Gothic UI','Meiryo','Noto Sans JP',sans-serif; }
  #panel { padding: 30px 38px; }
  p { margin: 0 0 18px; font-size: 34px; line-height: 1.25; font-weight: 500; letter-spacing: .5px; white-space: nowrap; }
</style></head><body><div id="panel">
  <p id="line1">今日はとてもいい天気ですね。</p>
  <p id="line2">ちょっと待って、それマジ？</p>
  <p id="line3">彼女は駅前のカフェで友達と待ち合わせをしている。</p>
</div></body></html>`;

const testWindowPromise = app.waitForEvent('window');
const testWinInfo = await app.evaluate(async ({ BrowserWindow }, html) => {
  const win = new BrowserWindow({
    x: 140,
    y: 90,
    width: 1120,
    height: 390,
    frame: false,
    backgroundColor: '#ffffff',
    alwaysOnTop: true,
    skipTaskbar: true,
    show: false,
    webPreferences: { nodeIntegration: false, contextIsolation: true },
  });
  await win.loadURL('data:text/html;charset=utf-8,' + encodeURIComponent(html));
  win.setAlwaysOnTop(true, 'screen-saver');
  win.show();
  win.focus();
  win.moveTop();
  return { id: win.id, bounds: win.getBounds() };
}, sampleHtml);
const testPage = await testWindowPromise;
await testPage.waitForSelector('#panel');
await testPage.waitForTimeout(500);
console.log('Test window:', testWinInfo);
const panelBox = await testPage.locator('#panel').boundingBox();
console.log('Panel box:', panelBox);

// Create a small "test window" screenshot for reference.
await testPage.screenshot({ path: path.join(outDir, '10-sample-window.png') });

await readerPage.bringToFront();
await readerPage.locator('.capture-btn').click();
await readerPage.waitForTimeout(900);

let overlayPages = [];
for (let i = 0; i < 40; i++) {
  overlayPages = app.windows().filter((w) => w.url().includes('overlay.html'));
  if (overlayPages.length >= primary.displays) break;
  await new Promise((r) => setTimeout(r, 150));
}
console.log('Overlay windows:', overlayPages.map((w) => w.url()));
console.log('Window info:', await app.evaluate(({ BrowserWindow }) =>
  BrowserWindow.getAllWindows().map((w) => ({
    title: w.getTitle(),
    bounds: w.getBounds(),
    content: w.getContentBounds(),
    visible: w.isVisible(),
    url: w.webContents.getURL().slice(-80),
  })),
));
for (const ov of overlayPages) {
  ov.on('console', (msg) => console.log('[overlay console]', msg.type(), msg.text()));
  ov.on('pageerror', (err) => console.log('[overlay pageerror]', err.message));
}
readerPage.on('console', (msg) => console.log('[reader console]', msg.type(), msg.text()));

const primaryOverlay = overlayPages.find((w) => w.url().includes('displayId=' + primary.id));
if (!primaryOverlay) throw new Error('Primary overlay not found');
await primaryOverlay.waitForSelector('.overlay');
await primaryOverlay.waitForTimeout(300);
await primaryOverlay.screenshot({ path: path.join(outDir, '11-overlay-idle.png') });

// Drag over the text in the test window (staying inside its bounds so no
// unrelated desktop content leaks into the capture).
const pad = 16;
const startX = testWinInfo.bounds.x + pad;
const startY = testWinInfo.bounds.y + pad;
const endX = testWinInfo.bounds.x + testWinInfo.bounds.width - pad;
const endY = testWinInfo.bounds.y + 276;
// Overlay coordinates are relative to the display's top-left.
const sx = startX - primary.bounds.x;
const sy = startY - primary.bounds.y;
const ex = endX - primary.bounds.x;
const ey = endY - primary.bounds.y;
console.log('Drag coords (overlay):', { sx, sy, ex, ey });
await primaryOverlay.mouse.move(sx, sy);
await primaryOverlay.mouse.down();
await primaryOverlay.mouse.move((sx + ex) / 2, (sy + ey) / 2, { steps: 6 });
await primaryOverlay.mouse.move(ex, ey, { steps: 6 });
await primaryOverlay.waitForTimeout(220);
await primaryOverlay.screenshot({ path: path.join(outDir, '12-overlay-dragging.png') });
await primaryOverlay.mouse.up();
let loadingShot = false;
for (let i = 0; i < 120; i++) {
  const loading = readerPage.locator('.loading-view');
  if ((await loading.count()) && (await loading.isVisible().catch(() => false))) {
    await readerPage.waitForTimeout(180);
    await readerPage.screenshot({ path: path.join(outDir, '12c-loading-view.png') });
    loadingShot = true;
    break;
  }
  await readerPage.waitForTimeout(30);
}
console.log('Captured loading view:', loadingShot);
await readerPage.waitForTimeout(1200);
console.log('Windows after mouse up:', app.windows().map((w) => w.url().slice(-70)));
console.log('Reader body after mouse up:', (await readerPage.locator('body').innerText()).slice(0, 700).replace(/\n+/g, ' | '));
await readerPage.screenshot({ path: path.join(outDir, '12b-after-mouseup.png') });
try {
  await readerPage.waitForSelector('.reader-split', { timeout: 22000 });
} catch (err) {
  console.log('READER STATE ON FAILURE:', (await readerPage.locator('body').innerText()).replace(/\n+/g, ' | ').slice(0, 1400));
  await readerPage.screenshot({ path: path.join(outDir, '12c-failure.png') });
  throw err;
}
await readerPage.waitForTimeout(1500);
const capturedText = await readerPage.locator('.reading-text').innerText();
const stats = await readerPage.locator('.reading-stats').innerText();
const source = await readerPage.locator('.reading-source').innerText();
const ocrEngine = await readerPage.locator('.reading-pane').getAttribute('data-ocr-engine');
console.log('CAPTURED TEXT:', JSON.stringify(capturedText));
console.log('STATS:', stats);
console.log('SOURCE:', source, 'OCR ENGINE:', ocrEngine);
const expectedEngine = process.env.MIYO_OCR_ENGINE === 'windows' ? 'windows' : 'local';
if (ocrEngine !== expectedEngine) {
  throw new Error(`Expected OCR engine ${expectedEngine}, got ${ocrEngine}`);
}
for (const phrase of ['今日はとてもいい天気ですね', 'ちょっと待って', '彼女は駅前のカフェで友達と待ち合わせをしている']) {
  if (!capturedText.includes(phrase)) throw new Error(`Captured text missed ${JSON.stringify(phrase)}: ${JSON.stringify(capturedText)}`);
}
await readerPage.screenshot({ path: path.join(outDir, '13-reader-after-ocr.png') });

// Hover the first token and capture the card.
await readerPage.locator('.token').first().hover();
await readerPage.waitForTimeout(1300);
console.log('Card word after hover:', await readerPage.locator('.hc-word').first().innerText());
await readerPage.screenshot({ path: path.join(outDir, '14-reader-ocr-hover.png') });

// Open the edit modal from the captured session; it should show the reference capture.
await readerPage.keyboard.press('Escape');
await readerPage.waitForTimeout(200);
await readerPage.getByRole('button', { name: /Edit text/i }).click();
await readerPage.waitForSelector('.text-modal');
await readerPage.waitForTimeout(350);
await readerPage.screenshot({ path: path.join(outDir, '15-edit-capture-modal.png') });
console.log('Edit modal has reference image:', await readerPage.locator('.text-reference-image img').count());
await readerPage.keyboard.press('Escape');
await readerPage.waitForTimeout(300);

// Cancel test: open overlay from the reader and press Escape.
await readerPage.locator('.capture-btn').click();
for (let i = 0; i < 30; i++) {
  if (app.windows().some((w) => w.url().includes('overlay.html'))) break;
  await readerPage.waitForTimeout(150);
}
await readerPage.waitForTimeout(600);
const overlays2 = app.windows().filter((w) => w.url().includes('overlay.html'));
console.log('Overlay count for cancel test:', overlays2.length);
console.log('Overlay bounds after setBounds fix:', await app.evaluate(({ BrowserWindow }) =>
  BrowserWindow.getAllWindows().filter((w) => w.getTitle().includes('Select Japanese')).map((w) => w.getBounds()),
));
const overlay2 = overlays2.find((w) => w.url().includes('displayId=' + primary.id)) || overlays2[0];
await overlay2.waitForSelector('.overlay');
await overlay2.keyboard.press('Escape').catch(() => undefined);
await readerPage.waitForTimeout(700);
const visibleAfterCancel = await readerPage.locator('.reader-split').isVisible();
console.log('Reader visible after cancel:', visibleAfterCancel, 'overlays left:', app.windows().filter((w) => w.url().includes('overlay.html')).length);

// Blank capture: selecting a white area should land on the friendly error view,
// from which "Back to last reading" returns to the existing session.
await readerPage.locator('.capture-btn').click();
for (let i = 0; i < 30; i++) {
  if (app.windows().some((w) => w.url().includes('overlay.html'))) break;
  await readerPage.waitForTimeout(150);
}
await readerPage.waitForTimeout(600);
const overlays3 = app.windows().filter((w) => w.url().includes('overlay.html'));
const overlay3 = overlays3.find((w) => w.url().includes('displayId=' + primary.id)) || overlays3[0];
await overlay3.waitForSelector('.overlay');
const bx1 = testWinInfo.bounds.x + 600;
const by1 = testWinInfo.bounds.y + 318;
const bx2 = testWinInfo.bounds.x + 900;
const by2 = testWinInfo.bounds.y + 376;
await overlay3.mouse.move(bx1 - primary.bounds.x, by1 - primary.bounds.y);
await overlay3.mouse.down();
await overlay3.mouse.move(bx2 - primary.bounds.x, by2 - primary.bounds.y, { steps: 5 });
await overlay3.mouse.up();
await readerPage.waitForSelector('.error-view', { timeout: 25000 });
await readerPage.waitForTimeout(400);
console.log('Blank selection result:', (await readerPage.locator('body').innerText()).replace(/\n+/g, ' | ').slice(0, 550));
await readerPage.screenshot({ path: path.join(outDir, '16-empty-capture-error.png') });
if (await readerPage.locator('.error-view').count()) {
  const backButton = readerPage.getByRole('button', { name: /Back to last reading/i });
  if (await backButton.count()) {
    await backButton.click();
    await readerPage.waitForSelector('.reader-split');
    await readerPage.waitForTimeout(300);
    console.log('Back to reading works after error:', await readerPage.locator('.reader-split').isVisible());
  }
}

await app.evaluate(({ BrowserWindow }, id) => {
  const win = BrowserWindow.fromId(id);
  if (win) win.destroy();
}, testWinInfo.id);

await app.close();
console.log('OCR E2E complete.');
