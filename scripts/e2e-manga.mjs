import { _electron as electron } from 'playwright-core';
import { createRequire } from 'node:module';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';

// Real vertical manga check. Fixture: Wikipe-tan manga page 2 by Kasuga,
// CC BY-SA 3.0, via Wikimedia Commons (docs/evaluation/wikipetan-manga-2.jpg).
// The speech bubble selected here reads right-to-left:
// あーあ せっかくここから「みんな知ってるけど名前は知らない物」の話が
// ふくらむとこだったのにさあ

const require = createRequire(import.meta.url);
const electronPath = require('electron');
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const outDir = path.join(root, '.scratch', 'e2e');
fs.mkdirSync(outDir, { recursive: true });
const profileDir = path.join(root, '.scratch', 'test-profile-manga');
fs.rmSync(profileDir, { recursive: true, force: true });
const env = { ...process.env };
delete env.ELECTRON_RUN_AS_NODE;
delete env.ELECTRON_ENABLE_LOGGING;
env.MIYO_OCR_DEBUG_DIR = path.join(root, '.scratch', 'ocr-debug-manga');

const imgPath = path.join(root, 'docs', 'evaluation', 'wikipetan-manga-2.jpg');
const imgB64 = fs.readFileSync(imgPath).toString('base64');
const app = await electron.launch({
  executablePath: electronPath,
  args: ['.', '--user-data-dir=' + profileDir],
  cwd: root,
  env,
});
let testWinId = null;
try {
  const readerPage = await app.firstWindow();
  await readerPage.waitForSelector('.welcome', { timeout: 30000 });
  await readerPage.waitForTimeout(400);
  const primary = await app.evaluate(({ screen }) => {
    const d = screen.getPrimaryDisplay();
    return { id: d.id, bounds: d.bounds };
  });
  const html = `<!doctype html><html><head><meta charset="utf-8"><style>
    html,body{margin:0;width:100%;height:100%;background:#ffffff;overflow:hidden;}
    img{display:block;width:540px;height:720px;image-rendering:auto;}
  </style></head><body><img src="data:image/jpeg;base64,${imgB64}"></body></html>`;
  const winPromise = app.waitForEvent('window');
  const winInfo = await app.evaluate(async ({ BrowserWindow }, { html, x, y }) => {
    const win = new BrowserWindow({
      x, y, width: 540, height: 720, frame: false, backgroundColor: '#ffffff', alwaysOnTop: true, skipTaskbar: true, show: false,
      webPreferences: { nodeIntegration: false, contextIsolation: true },
    });
    win.setBounds({ x, y, width: 540, height: 720 });
    await win.loadURL('data:text/html;charset=utf-8,' + encodeURIComponent(html));
    win.setAlwaysOnTop(true, 'screen-saver');
    win.show();
    win.moveTop();
    return { id: win.id, bounds: win.getBounds() };
  }, { html, x: 200, y: 120 });
  testWinId = winInfo.id;
  const testPage = await winPromise;
  await testPage.waitForSelector('img');
  await testPage.waitForTimeout(700);

  await readerPage.locator('.capture-btn').click();
  let overlays = [];
  for (let i = 0; i < 40; i++) {
    overlays = app.windows().filter((w) => w.url().includes('overlay.html'));
    if (overlays.length >= 3) break;
    await readerPage.waitForTimeout(150);
  }
  await readerPage.waitForTimeout(700);
  const overlay = app.windows().find((w) => w.url().includes('overlay.html') && w.url().includes('displayId=' + primary.id));
  if (!overlay) throw new Error('overlay missing');
  await overlay.waitForSelector('.overlay');

  // Top-right speech bubble, including a little of its border (local coords).
  const [localX, localY, localW, localH] = [350, 35, 170, 170];
  const sx = winInfo.bounds.x + localX - primary.bounds.x;
  const sy = winInfo.bounds.y + localY - primary.bounds.y;
  const ex = winInfo.bounds.x + localX + localW - primary.bounds.x;
  const ey = winInfo.bounds.y + localY + localH - primary.bounds.y;
  await overlay.mouse.move(sx, sy);
  await overlay.mouse.down();
  await overlay.mouse.move((sx + ex) / 2, (sy + ey) / 2, { steps: 4 });
  await overlay.mouse.move(ex, ey, { steps: 4 });
  await overlay.mouse.up();
  await readerPage.waitForSelector('.reader-split, .error-view', { timeout: 30000 });
  await readerPage.waitForTimeout(1000);
  const text = await readerPage.locator('.reading-text').innerText().catch(() => '(no reading text)');
  console.log('MANGA OCR TEXT:', JSON.stringify(text));
  await readerPage.screenshot({ path: path.join(outDir, '94-manga-reader.png') });

  const expected = ['あーあ', 'みんな知ってるけど', '名前は知らない', 'ふくらむ'];
  const positions = expected.map((needle) => text.indexOf(needle));
  console.log('Manga phrase positions:', positions);
  if (positions.some((i) => i < 0)) {
    throw new Error('Manga bubble OCR missed an expected key phrase: ' + JSON.stringify(text));
  }
  if (!positions.every((v, i) => i === 0 || v > positions[i - 1])) {
    throw new Error('Manga bubble OCR did not read right-to-left in order: ' + JSON.stringify(text));
  }
  console.log('Manga E2E complete.');
} catch (error) {
  console.error('Manga E2E failed:', error);
  process.exitCode = 1;
} finally {
  if (testWinId !== null) {
    await app.evaluate(({ BrowserWindow }, id) => { try { BrowserWindow.fromId(id)?.destroy(); } catch {} }, testWinId).catch(() => undefined);
  }
  await app.close().catch(() => undefined);
}
