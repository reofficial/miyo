// OCR quality E2E: capture the synthetic stress fixtures through Miyo's real
// overlay → OCR → layout path and check the text users read. These fixtures
// target the cases Windows OCR struggles with (outlined game text, tiny UI,
// stylized titles, mixed Latin/Japanese with kanji-variant traps, old scans).
// Fixtures: docs/evaluation/ocr-stress/ (synthetic, Noto fonts, no copyrighted
// screenshots). The local PP-OCRv6 engine must handle all five.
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
const profileDir = path.join(root, '.scratch', 'test-profile-ocr-quality');
fs.rmSync(profileDir, { recursive: true, force: true });
const env = { ...process.env };
delete env.ELECTRON_RUN_AS_NODE;
delete env.ELECTRON_ENABLE_LOGGING;
env.MIYO_OCR_DEBUG_DIR = path.join(root, '.scratch', 'ocr-debug-quality');

const fixtureDir = path.join(root, 'docs', 'evaluation', 'ocr-stress');
const fixtures = [
  {
    name: 'game-outlined',
    file: 'game-outlined.png',
    w: 660,
    h: 170,
    checks: ['異世界の門が開く', '冒険の始まりだ', '冒険者ギルドへようこそ'],
    forbid: [],
  },
  {
    name: 'small-ui',
    file: 'small-ui.png',
    w: 480,
    h: 120,
    checks: ['クエスト達成', '24時間後に消滅', '推奨レベル'],
    forbid: [],
  },
  {
    name: 'stylized-title',
    file: 'stylized-title.png',
    w: 520,
    h: 140,
    checks: ['星降る夜の約束', '限定イベント開催中'],
    forbid: [],
  },
  {
    name: 'mixed-ui',
    file: 'mixed-ui.png',
    w: 460,
    h: 80,
    checks: ['攻撃力', '装備を強化する', '所持金', '残り時間'],
    forbid: ['攻擊', '时間'],
  },
  {
    name: 'old-scan',
    file: 'old-scan.png',
    w: 520,
    h: 150,
    checks: ['放課後の待ち合わせ', 'カフェ', '待ち合わせをしている'],
    forbid: [],
  },
];
const PAD = 16;
const GAP = 16;
let cursorY = PAD;
for (const f of fixtures) {
  f.x = PAD;
  f.y = cursorY;
  cursorY += f.h + GAP;
}
const windowWidth = 700;
const windowHeight = cursorY + PAD;
const html = `<!doctype html><html><head><meta charset="utf-8"><style>
  html,body{margin:0;width:100%;height:100%;background:#ffffff;overflow:hidden;}
  img{display:block;image-rendering:auto;}
</style></head><body>${fixtures
  .map(
    (f) =>
      `<img src="data:image/png;base64,${fs.readFileSync(path.join(fixtureDir, f.file)).toString('base64')}" style="position:absolute;left:${f.x}px;top:${f.y}px;width:${f.w}px;height:${f.h}px">`,
  )
  .join('')}</body></html>`;

const app = await electron.launch({
  executablePath: electronPath,
  args: ['.', '--user-data-dir=' + profileDir],
  cwd: root,
  env,
});
let testWinId = null;
const results = [];
try {
  const readerPage = await app.firstWindow();
  await readerPage.waitForSelector('.welcome', { timeout: 30000 });
  await readerPage.waitForTimeout(600);
  const primary = await app.evaluate(({ screen }) => {
    const d = screen.getPrimaryDisplay();
    return { id: d.id, bounds: d.bounds };
  });

  const winPromise = app.waitForEvent('window');
  const winInfo = await app.evaluate(
    async ({ BrowserWindow }, { html, x, y, width, height }) => {
      const win = new BrowserWindow({
        x,
        y,
        width,
        height,
        frame: false,
        backgroundColor: '#ffffff',
        alwaysOnTop: true,
        skipTaskbar: true,
        show: false,
        webPreferences: { nodeIntegration: false, contextIsolation: true },
      });
      win.setBounds({ x, y, width, height });
      await win.loadURL('data:text/html;charset=utf-8,' + encodeURIComponent(html));
      win.setAlwaysOnTop(true, 'screen-saver');
      win.show();
      win.moveTop();
      return { id: win.id, bounds: win.getBounds() };
    },
    { html, x: 50, y: 60, width: windowWidth, height: windowHeight },
  );
  testWinId = winInfo.id;
  const testPage = await winPromise;
  await testPage.waitForSelector('img');
  await testPage.waitForTimeout(700);

  const openOverlay = async () => {
    await readerPage.locator('.capture-btn').click();
    for (let i = 0; i < 50; i++) {
      const overlays = app.windows().filter((w) => w.url().includes('overlay.html'));
      if (overlays.length) break;
      await readerPage.waitForTimeout(150);
    }
    await readerPage.waitForTimeout(700);
    const overlay = app
      .windows()
      .find((w) => w.url().includes('overlay.html') && w.url().includes('displayId=' + primary.id));
    if (!overlay) throw new Error('Overlay window was not created.');
    await overlay.waitForSelector('.overlay');
    return overlay;
  };

  for (const f of fixtures) {
    const overlay = await openOverlay();
    const previousText = await readerPage.locator('.reading-text').innerText().catch(() => null);
    const margin = 6;
    const x1 = winInfo.bounds.x + f.x - margin - primary.bounds.x;
    const y1 = winInfo.bounds.y + f.y - margin - primary.bounds.y;
    const x2 = winInfo.bounds.x + f.x + f.w + margin - primary.bounds.x;
    const y2 = winInfo.bounds.y + f.y + f.h + margin - primary.bounds.y;
    await overlay.mouse.move(x1, y1);
    await overlay.mouse.down();
    await overlay.mouse.move((x1 + x2) / 2, (y1 + y2) / 2, { steps: 4 });
    await overlay.mouse.move(x2, y2, { steps: 4 });
    await overlay.mouse.up();
    // A reader from the previous capture is still mounted, so wait for the new
    // result rather than for `.reader-split` (which is already visible).
    let settled = false;
    for (let i = 0; i < 160; i++) {
      if (await readerPage.locator('.error-view').count()) {
        settled = true;
        break;
      }
      const current = await readerPage.locator('.reading-text').innerText().catch(() => null);
      const loading = await readerPage.locator('.loading-view').count();
      if (current !== null && current !== previousText && !loading) {
        settled = true;
        break;
      }
      await readerPage.waitForTimeout(200);
    }
    if (!settled) throw new Error(`${f.name}: capture did not produce a new reading in time.`);
    await readerPage.waitForTimeout(500);
    if (await readerPage.locator('.error-view').count()) {
      const body = (await readerPage.locator('body').innerText()).replace(/\n+/g, ' | ').slice(0, 900);
      throw new Error(`${f.name}: landed on error view: ${body}`);
    }
    const text = await readerPage.locator('.reading-text').innerText();
    const engine = await readerPage.locator('.reading-pane').getAttribute('data-ocr-engine');
    await readerPage.screenshot({ path: path.join(outDir, `97-ocr-quality-${f.name}.png`) });
    const missing = f.checks.filter((phrase) => !text.includes(phrase));
    const forbidden = f.forbid.filter((phrase) => text.includes(phrase));
    results.push({ name: f.name, engine, text, missing, forbidden });
    console.log(`\n[${f.name}] engine=${engine}`);
    console.log('  text:', JSON.stringify(text));
    if (engine !== 'local') throw new Error(`${f.name}: expected the local OCR engine, got ${engine}`);
    if (missing.length) throw new Error(`${f.name}: missing phrases ${JSON.stringify(missing)} in ${JSON.stringify(text)}`);
    if (forbidden.length) throw new Error(`${f.name}: contained wrong variants ${JSON.stringify(forbidden)} in ${JSON.stringify(text)}`);
  }
  console.log('\nOCR quality E2E complete:', results.length, 'fixtures passed.');
} catch (error) {
  console.error('OCR quality E2E failed:', error);
  process.exitCode = 1;
} finally {
  if (testWinId !== null) {
    await app
      .evaluate(({ BrowserWindow }, id) => {
        try {
          BrowserWindow.fromId(id)?.destroy();
        } catch {
          /* ignore */
        }
      }, testWinId)
      .catch(() => undefined);
  }
  await app.close().catch(() => undefined);
}
