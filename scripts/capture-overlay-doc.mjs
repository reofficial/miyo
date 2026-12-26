import { _electron as electron } from 'playwright-core';
import { createRequire } from 'node:module';
import { execFileSync } from 'node:child_process';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const electronPath = require('electron');
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const rawDir = path.join(root, '.scratch', 'docs-raw');
fs.mkdirSync(rawDir, { recursive: true });
const shots = path.join(root, 'docs', 'screenshots');
fs.mkdirSync(shots, { recursive: true });
const profileDir = path.join(root, '.scratch', 'test-profile-overlaydocs');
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
  await readerPage.waitForSelector('.welcome', { timeout: 30000 });
  await readerPage.waitForTimeout(500);
  const primary = await app.evaluate(({ screen }) => {
    const d = screen.getPrimaryDisplay();
    return { id: d.id, bounds: d.bounds };
  });
  const html = `<!doctype html><html><head><meta charset="utf-8"><style>
    html,body{margin:0;width:100%;height:100%;overflow:hidden;background:radial-gradient(circle at 74% 24%,#2a4675 0%,#0e1930 44%,#050912 100%);color:#f7f2e7;font-family:'Yu Gothic UI','Meiryo','Noto Sans JP',sans-serif;}
    .halo{position:absolute;right:120px;top:60px;width:560px;height:560px;border-radius:50%;background:radial-gradient(circle at 42% 36%,rgba(245,191,115,.42),rgba(195,71,46,.1) 55%,transparent 72%);}
    .ring{position:absolute;border-radius:50%;border:1px solid rgba(255,238,208,.12);}
    .ring.r1{right:60px;top:0;width:680px;height:680px;}
    .ring.r2{right:190px;top:130px;width:420px;height:420px;}
    .topbar{position:absolute;top:36px;left:52px;display:flex;align-items:center;gap:14px;font-size:13px;letter-spacing:.28em;color:rgba(247,242,231,.58);}
    .topbar i{display:inline-block;width:8px;height:8px;border-radius:50%;background:#e3a05a;box-shadow:0 0 16px rgba(227,160,90,.8);}
    .chapter{position:absolute;left:54px;top:112px;font-family:'Noto Serif JP','Yu Mincho',serif;font-size:24px;letter-spacing:.22em;color:rgba(247,242,231,.5);}
    .panel{position:absolute;left:170px;top:300px;width:1220px;padding:34px 44px 30px;border-left:3px solid #c3472e;background:linear-gradient(90deg,rgba(5,9,18,.62),rgba(5,9,18,.18) 82%,transparent);}
    .speaker{font-size:13px;font-weight:600;letter-spacing:.24em;color:#e8a65d;margin-bottom:15px;}
    .line{margin:0 0 16px;font-family:'Noto Serif JP','Yu Mincho',serif;font-size:33px;font-weight:500;line-height:1.3;letter-spacing:.5px;color:#fcf7ec;white-space:nowrap;}
    .line:last-child{margin-bottom:0;}
    .bottom{position:absolute;right:56px;bottom:44px;display:flex;gap:26px;font-size:12px;letter-spacing:.24em;color:rgba(247,242,231,.4);}
    .bar{position:absolute;left:0;right:0;bottom:0;height:4px;background:linear-gradient(90deg,#c3472e 0%,#e3a05a 34%,rgba(255,255,255,.1) 34%,rgba(255,255,255,.05) 100%);}
  </style></head><body>
    <div class="halo"></div><div class="ring r1"></div><div class="ring r2"></div>
    <div class="topbar"><i></i> VISUAL NOVEL DEMO · MIYO OVERLAY</div>
    <div class="chapter">第一話　放課後の待ち合わせ</div>
    <div id="panel" class="panel">
      <div class="speaker">MIKA · CAFÉ, AFTER SCHOOL</div>
      <p class="line">今日はとてもいい天気ですね。</p>
      <p class="line">ちょっと待って、それマジ？</p>
      <p class="line">彼女は駅前のカフェで友達と待ち合わせをしている。</p>
    </div>
    <div class="bottom"><span>AUTO</span><span>LOG</span><span>SKIP</span></div>
    <div class="bar"></div>
  </body></html>`;
  const winPromise = app.waitForEvent('window');
  const winInfo = await app.evaluate(async ({ BrowserWindow }, { html, bounds }) => {
    const win = new BrowserWindow({
      x: bounds.x, y: bounds.y, width: bounds.width, height: bounds.height, frame: false, backgroundColor: '#050912', alwaysOnTop: true, skipTaskbar: true, show: false,
      webPreferences: { nodeIntegration: false, contextIsolation: true },
    });
    win.setBounds(bounds);
    await win.loadURL('data:text/html;charset=utf-8,' + encodeURIComponent(html));
    win.setAlwaysOnTop(true, 'screen-saver');
    win.show();
    win.moveTop();
    return { id: win.id, bounds: win.getBounds() };
  }, { html, bounds: primary.bounds });
  testWinId = winInfo.id;
  const testPage = await winPromise;
  await testPage.waitForSelector('#panel');
  await testPage.waitForTimeout(700);
  const panel = await testPage.locator('#panel').boundingBox();
  await testPage.screenshot({ path: path.join(rawDir, 'overlay-scene.png') });

  await readerPage.locator('.capture-btn').click();
  let overlays = [];
  for (let i = 0; i < 50; i++) {
    overlays = app.windows().filter((w) => w.url().includes('overlay.html'));
    if (overlays.length >= 3) break;
    await readerPage.waitForTimeout(150);
  }
  await readerPage.waitForTimeout(700);
  const overlay = app.windows().find((w) => w.url().includes('overlay.html') && w.url().includes('displayId=' + primary.id));
  if (!overlay) throw new Error('primary overlay missing');
  await overlay.waitForSelector('.overlay');

  const pad = 16;
  const sx = winInfo.bounds.x + panel.x - pad - primary.bounds.x;
  const sy = winInfo.bounds.y + panel.y - pad - primary.bounds.y;
  const ex = winInfo.bounds.x + panel.x + panel.width + pad - primary.bounds.x;
  const ey = winInfo.bounds.y + panel.y + panel.height + pad - primary.bounds.y;
  await overlay.mouse.move(sx, sy);
  await overlay.mouse.down();
  await overlay.mouse.move((sx + ex) / 2, (sy + ey) / 2, { steps: 5 });
  await overlay.mouse.move(ex, ey, { steps: 5 });
  await overlay.waitForTimeout(400);

  const rawPath = path.join(rawDir, 'overlay-desktop.png');
  const ps = `Add-Type -AssemblyName System.Windows.Forms; Add-Type -AssemblyName System.Drawing; $b=[System.Windows.Forms.Screen]::PrimaryScreen.Bounds; $bmp=New-Object System.Drawing.Bitmap $b.Width,$b.Height; $g=[System.Drawing.Graphics]::FromImage($bmp); $g.CopyFromScreen($b.Location,[System.Drawing.Point]::Empty,$b.Size); $bmp.Save('${rawPath.replace(/'/g, "''")}',[System.Drawing.Imaging.ImageFormat]::Png); $g.Dispose(); $bmp.Dispose()`;
  execFileSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', ps], { windowsHide: true, timeout: 20000 });
  console.log('Raw overlay screenshot saved:', fs.existsSync(rawPath), rawPath);
  await overlay.mouse.up();
  await readerPage.waitForTimeout(2500);
  await readerPage.screenshot({ path: path.join(rawDir, 'overlay-result-reader.png') }).catch(() => undefined);
  console.log('Overlay docs capture complete.');
} catch (error) {
  console.error('Overlay docs capture failed:', error);
  process.exitCode = 1;
} finally {
  if (testWinId !== null) {
    await app.evaluate(({ BrowserWindow }, id) => { try { BrowserWindow.fromId(id)?.destroy(); } catch {} }, testWinId).catch(() => undefined);
  }
  await app.close().catch(() => undefined);
}
