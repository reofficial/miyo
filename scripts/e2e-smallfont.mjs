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
const profileDir = path.join(root, '.scratch', 'test-profile-smallfont');
fs.rmSync(profileDir, { recursive: true, force: true });
const env = { ...process.env };
delete env.ELECTRON_RUN_AS_NODE;
delete env.ELECTRON_ENABLE_LOGGING;
env.MIYO_OCR_DEBUG_DIR = path.join(root, '.scratch', 'ocr-debug-small');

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
    html,body{margin:0;padding:0;background:#fff;color:#111;font-family:'Meiryo','Yu Gothic UI','Noto Sans JP',sans-serif;}
    #panel{padding:22px 26px;}
    p{margin:0 0 9px;line-height:1.35;white-space:nowrap;}
  </style></head><body><div id="panel">
    <p style="font-size:11px">今日はちょっと待って、それマジ？</p>
    <p style="font-size:13px">明日は友達とカフェで待ち合わせ。</p>
    <p style="font-size:15px">彼女は駅前の本屋で雑誌を買った。</p>
    <p style="font-size:18px">準備はできた？一緒に行こう！</p>
  </div></body></html>`;
  const winPromise = app.waitForEvent('window');
  const winInfo = await app.evaluate(async ({ BrowserWindow }, { html, x, y }) => {
    const win = new BrowserWindow({
      x, y, width: 640, height: 190, frame: false, backgroundColor: '#ffffff', alwaysOnTop: true, skipTaskbar: true, show: false,
      webPreferences: { nodeIntegration: false, contextIsolation: true },
    });
    win.setBounds({ x, y, width: 640, height: 190 });
    await win.loadURL('data:text/html;charset=utf-8,' + encodeURIComponent(html));
    win.setAlwaysOnTop(true, 'screen-saver');
    win.show();
    win.moveTop();
    return { id: win.id, bounds: win.getBounds(), visible: win.isVisible() };
  }, { html, x: 150, y: 100 });
  testWinId = winInfo.id;
  const testPage = await winPromise;
  await testPage.waitForSelector('#panel');
  await testPage.waitForTimeout(500);
  await testPage.screenshot({ path: path.join(outDir, '90-smallfont-test-window.png') });
  console.log('Test window:', winInfo);
  console.log('Windows before capture:', await app.evaluate(({ BrowserWindow }) =>
    BrowserWindow.getAllWindows().map((w) => ({ title: w.getTitle().slice(0, 30), bounds: w.getBounds(), visible: w.isVisible(), top: w.isAlwaysOnTop() })),
  ));
  await readerPage.waitForTimeout(150);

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
  const sx = winInfo.bounds.x + 10 - primary.bounds.x;
  const sy = winInfo.bounds.y + 10 - primary.bounds.y;
  const ex = winInfo.bounds.x + winInfo.bounds.width - 10 - primary.bounds.x;
  const ey = winInfo.bounds.y + winInfo.bounds.height - 10 - primary.bounds.y;
  await overlay.mouse.move(sx, sy);
  await overlay.mouse.down();
  await overlay.mouse.move((sx + ex) / 2, (sy + ey) / 2, { steps: 4 });
  await overlay.mouse.move(ex, ey, { steps: 4 });
  await overlay.mouse.up();
  await readerPage.waitForSelector('.reader-split, .error-view', { timeout: 25000 });
  await readerPage.waitForTimeout(900);
  const text = await readerPage.locator('.reading-text').innerText().catch(() => '(no reading text)');
  const body = await readerPage.locator('body').innerText();
  console.log('SMALL FONT STATE:', body.replace(/\n+/g, ' | ').slice(0, 600));
  console.log('SMALL FONT OCR TEXT:', JSON.stringify(text));
  await readerPage.screenshot({ path: path.join(outDir, '91-smallfont-reader.png') });
  if (!text.includes('マジ')) {
    console.log('WARNING: マジ was not recognised at 11px in this test');
  }
  console.log('Small-font E2E complete.');
} catch (error) {
  console.error('Small-font E2E failed:', error);
  process.exitCode = 1;
} finally {
  if (testWinId !== null) {
    await app.evaluate(({ BrowserWindow }, id) => { try { BrowserWindow.fromId(id)?.destroy(); } catch {} }, testWinId).catch(() => undefined);
  }
  await app.close().catch(() => undefined);
}
