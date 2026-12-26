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
const profileDir = path.join(root, '.scratch', 'test-profile-multi');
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

let testWinId = null;
try {
  const readerPage = await app.firstWindow();
  readerPage.on('pageerror', (err) => console.log('[pageerror]', err.message));
  await readerPage.waitForSelector('.welcome', { timeout: 30000 });
  await readerPage.waitForTimeout(500);

  const displayInfo = await app.evaluate(({ screen }) => {
    const displays = screen.getAllDisplays();
    const primaryId = screen.getPrimaryDisplay().id;
    return {
      primaryId,
      displays: displays.map((d) => ({
        id: d.id,
        bounds: d.bounds,
        workArea: d.workArea,
        scaleFactor: d.scaleFactor,
        primary: d.id === primaryId,
      })),
    };
  });
  console.log('Displays:', JSON.stringify(displayInfo));
  const preferScale = Number(process.env.TARGET_SCALE || 1);
  const secondary =
    displayInfo.displays.find((d) => !d.primary && d.scaleFactor === preferScale) ||
    displayInfo.displays.find((d) => !d.primary);
  if (!secondary) throw new Error('No secondary display available');

  const sampleHtml = `<!doctype html><html><head><meta charset="utf-8"><style>
    html,body { margin:0; padding:0; background:#ffffff; color:#111111; font-family:'Yu Gothic UI','Meiryo','Noto Sans JP',sans-serif; }
    #panel { padding: 36px 44px; }
    p { margin: 0 0 16px; font-size: 32px; line-height: 1.25; white-space: nowrap; }
  </style></head><body><div id="panel">
    <p>明日は早く起きて、友達と公園へ行く。</p>
    <p>「準備はできた？」と聞いた。</p>
  </div></body></html>`;

  const winPromise = app.waitForEvent('window');
  const testWin = await app.evaluate(async ({ BrowserWindow }, { html, x, y }) => {
    const win = new BrowserWindow({
      x,
      y,
      width: 1200,
      height: 320,
      frame: false,
      backgroundColor: '#ffffff',
      alwaysOnTop: true,
      skipTaskbar: true,
      show: false,
      webPreferences: { nodeIntegration: false, contextIsolation: true },
    });
    win.setBounds({ x, y, width: 1200, height: 320 });
    await win.loadURL('data:text/html;charset=utf-8,' + encodeURIComponent(html));
    win.setAlwaysOnTop(true, 'screen-saver');
    win.show();
    win.moveTop();
    return { id: win.id, bounds: win.getBounds() };
  }, {
    html: sampleHtml,
    x: secondary.bounds.x + 160,
    y: secondary.bounds.y + 120,
  });
  testWinId = testWin.id;
  const testPage = await winPromise;
  await testPage.waitForSelector('#panel');
  await testPage.waitForTimeout(400);
  console.log('Test window on secondary:', testWin);

  await readerPage.bringToFront();
  await readerPage.locator('.capture-btn').click();
  let overlays = [];
  for (let i = 0; i < 50; i++) {
    overlays = app.windows().filter((w) => w.url().includes('overlay.html'));
    if (overlays.length === displayInfo.displays.length) break;
    await readerPage.waitForTimeout(150);
  }
  console.log('Overlay count:', overlays.length);
  const overlay = overlays.find((w) => w.url().includes('displayId=' + secondary.id));
  if (!overlay) throw new Error('Secondary overlay not found');
  await overlay.waitForSelector('.overlay');
  await overlay.waitForTimeout(350);

  const insetX = 22;
  const insetY = 16;
  const startGlobalX = testWin.bounds.x + insetX;
  const startGlobalY = testWin.bounds.y + insetY;
  const endGlobalX = testWin.bounds.x + testWin.bounds.width - insetX;
  const endGlobalY = testWin.bounds.y + testWin.bounds.height - insetY;
  const sx = startGlobalX - secondary.bounds.x;
  const sy = startGlobalY - secondary.bounds.y;
  const ex = endGlobalX - secondary.bounds.x;
  const ey = endGlobalY - secondary.bounds.y;
  console.log('Secondary drag coords:', { sx, sy, ex, ey, viewport: await overlay.evaluate(() => ({ w: innerWidth, h: innerHeight })) });
  await overlay.mouse.move(sx, sy);
  await overlay.mouse.down();
  await overlay.mouse.move((sx + ex) / 2, (sy + ey) / 2, { steps: 5 });
  await overlay.mouse.move(ex, ey, { steps: 5 });
  await overlay.waitForTimeout(150);
  await overlay.screenshot({ path: path.join(outDir, '40-secondary-overlay.png') });
  await overlay.mouse.up();

  await readerPage.waitForSelector('.reader-split, .error-view', { timeout: 25000 });
  await readerPage.waitForTimeout(1000);
  const body = await readerPage.locator('body').innerText();
  console.log('STATE:', body.replace(/\n+/g, ' | ').slice(0, 700));
  console.log('Reader window bounds:', await app.evaluate(({ BrowserWindow }) => {
    const win = BrowserWindow.getAllWindows().find((w) => w.getTitle().includes('Japanese Reader'));
    return win ? win.getBounds() : null;
  }));
  console.log('Reader renderer viewport:', await readerPage.evaluate(() => ({ w: innerWidth, h: innerHeight, dpr: devicePixelRatio })));
  await readerPage.screenshot({ path: path.join(outDir, '41-secondary-capture-reader.png') });
  if (await readerPage.locator('.error-view').count()) {
    throw new Error('Secondary capture produced an error state');
  }
  console.log('Multi-display OCR source:', await readerPage.locator('.reading-source').innerText());
  console.log('Multi-display OCR text:', JSON.stringify(await readerPage.locator('.reading-text').innerText()));
  console.log('Multi-display E2E complete.');
} catch (error) {
  console.error('Multi-display E2E failed:', error);
  process.exitCode = 1;
} finally {
  if (testWinId !== null) {
    await app.evaluate(({ BrowserWindow }, id) => {
      try {
        BrowserWindow.fromId(id)?.destroy();
      } catch {}
    }, testWinId).catch(() => undefined);
  }
  await app.close().catch(() => undefined);
}
