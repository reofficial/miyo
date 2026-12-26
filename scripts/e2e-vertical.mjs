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
const profileDir = path.join(root, '.scratch', 'test-profile-vertical');
fs.rmSync(profileDir, { recursive: true, force: true });
const env = { ...process.env };
delete env.ELECTRON_RUN_AS_NODE;
delete env.ELECTRON_ENABLE_LOGGING;
env.MIYO_OCR_DEBUG_DIR = path.join(root, '.scratch', 'ocr-debug-vertical');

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
    html,body{margin:0;width:100%;height:100%;overflow:hidden;background:#fbf8f1;color:#1c1c1c;font-family:'Noto Serif JP','Yu Mincho','YuMincho',serif;}
    #content{position:absolute;top:32px;right:40px;display:flex;flex-direction:row-reverse;align-items:flex-start;gap:22px;}
    .bubble{writing-mode:vertical-rl;text-orientation:mixed;font-size:30px;line-height:1.66;letter-spacing:.06em;font-weight:500;background:#fff;border:2px solid #232323;border-radius:22px;padding:20px 16px;max-height:660px;}
    .caption{writing-mode:vertical-rl;font-size:23px;letter-spacing:.09em;padding-top:8px;color:#3a3a3a;max-height:660px;}
  </style></head><body><div id="content">
    <div class="bubble">今日はとてもいい天気ですね。</div>
    <div class="bubble">ちょっと待って、それマジ？</div>
    <div class="bubble">彼女は駅前のカフェで友達と待ち合わせをしている。</div>
    <div class="caption">第一話　放課後の待ち合わせ</div>
  </div></body></html>`;
  const winPromise = app.waitForEvent('window');
  const winInfo = await app.evaluate(async ({ BrowserWindow }, { html, x, y }) => {
    const win = new BrowserWindow({
      x, y, width: 1000, height: 840, frame: false, backgroundColor: '#fbf8f1', alwaysOnTop: true, skipTaskbar: true, show: false,
      webPreferences: { nodeIntegration: false, contextIsolation: true },
    });
    win.setBounds({ x, y, width: 1000, height: 840 });
    await win.loadURL('data:text/html;charset=utf-8,' + encodeURIComponent(html));
    win.setAlwaysOnTop(true, 'screen-saver');
    win.show();
    win.moveTop();
    return { id: win.id, bounds: win.getBounds() };
  }, { html, x: 180, y: 110 });
  testWinId = winInfo.id;
  const testPage = await winPromise;
  await testPage.waitForSelector('#content');
  await testPage.waitForTimeout(700);
  const contentBox = await testPage.locator('#content').boundingBox();
  await testPage.screenshot({ path: path.join(outDir, '92-vertical-test-window.png') });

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

  const pad = 14;
  const sx = winInfo.bounds.x + contentBox.x - pad - primary.bounds.x;
  const sy = winInfo.bounds.y + contentBox.y - pad - primary.bounds.y;
  const ex = winInfo.bounds.x + contentBox.x + contentBox.width + pad - primary.bounds.x;
  const ey = winInfo.bounds.y + contentBox.y + contentBox.height + pad - primary.bounds.y;
  await overlay.mouse.move(sx, sy);
  await overlay.mouse.down();
  await overlay.mouse.move((sx + ex) / 2, (sy + ey) / 2, { steps: 4 });
  await overlay.mouse.move(ex, ey, { steps: 4 });
  await overlay.mouse.up();
  await readerPage.waitForSelector('.reader-split, .error-view', { timeout: 30000 });
  await readerPage.waitForTimeout(1000);
  const text = await readerPage.locator('.reading-text').innerText().catch(() => '(no reading text)');
  console.log('VERTICAL OCR TEXT:', JSON.stringify(text));
  await readerPage.screenshot({ path: path.join(outDir, '92-vertical-reader.png') });

  const order = ['今日は', 'ちょっと待って', '彼女は', '第一話'].map((needle) => text.indexOf(needle));
  const allFound = order.every((i) => i >= 0);
  const ordered = order.every((v, i) => i === 0 || (v > order[i - 1] && order[i - 1] >= 0));
  console.log('Vertical order:', order, 'allFound:', allFound, 'rightToLeft:', ordered);
  if (!allFound) throw new Error('Vertical OCR missed expected text: ' + JSON.stringify(text));
  if (!ordered) throw new Error('Vertical OCR reading order is wrong (expected right-to-left columns): ' + JSON.stringify(text));
  if (!/マジ/.test(text)) throw new Error('Vertical OCR misread マジ: ' + JSON.stringify(text));
  console.log('Vertical E2E complete.');
} catch (error) {
  console.error('Vertical E2E failed:', error);
  process.exitCode = 1;
} finally {
  if (testWinId !== null) {
    await app.evaluate(({ BrowserWindow }, id) => { try { BrowserWindow.fromId(id)?.destroy(); } catch {} }, testWinId).catch(() => undefined);
  }
  await app.close().catch(() => undefined);
}
