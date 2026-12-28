import {
  app,
  BrowserWindow,
  clipboard,
  desktopCapturer,
  globalShortcut,
  ipcMain,
  Menu,
  nativeImage,
  screen,
  shell,
  Tray,
  type Display,
  type IpcMainEvent,
  type IpcMainInvokeEvent,
  type MenuItemConstructorOptions,
  type NativeImage,
} from 'electron';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { ConfigStore, normalizeBaseUrl } from './config';
import { AiService, type RecallKanjiContext } from './ai';
import { TtsService } from './tts';
import { KanjiStore } from './kanji';
import { JishoService } from './jisho';
import { cleanOcrResult, getOcrStatus, OcrError, recognizeImageFile } from './ocr';
import { shutdownLocalOcr } from './ocr-local';
import { initTokenizer, tokenizeText } from './tokenizer';
import { checkForUpdates, getUpdateState, initUpdater, installUpdate } from './updater';
import { DEFAULT_HOTKEY, hotkeyCandidates } from '../shared/hotkey';
import { extractKanji, isKanji } from '../shared/kanji-text';
import type {
  BootstrapInfo,
  CaptureInfo,
  CaptureResultPayload,
  AiTestResult,
  PublicSettings,
  RecallRequest,
  SettingsPatch,
  TokenizedText,
  UpdateState,
  WordRecall,
} from '../shared/types';

const READER_DEFAULT_WIDTH = 1120;
const READER_DEFAULT_HEIGHT = 780;
const READER_MIN_WIDTH = 860;
const READER_MIN_HEIGHT = 600;
const OVERLAY_FADE_MS = 130;
const SCREEN_OCR_MAX_DIMENSION = 2600;

let config: ConfigStore;
let jisho: JishoService;
let ai: AiService;
let tts: TtsService;
let kanji: KanjiStore;
const recallCache = new Map<string, WordRecall>();
let readerWin: BrowserWindow | null = null;
let tray: Tray | null = null;
let iconPath = '';
let trayIconPath = '';
let taskbarIconPath = '';
let readerRendererReady = false;
let readerLoadPromise: Promise<void> = Promise.resolve();
let queuedRendererMessages: Array<{ channel: string; payload: unknown }> = [];
let readerWasVisibleBeforeOverlay = false;
let trayHintShown = false;
let lastUpdaterStatus = '';
let updateBalloonVersion = '';

type Phase = 'idle' | 'selecting' | 'processing';
let phase: Phase = 'idle';
let overlayWindows: BrowserWindow[] = [];
let overlayMeta = new Map<number, { displayId: number; cursorDisplayId: number }>();
let overlayClosing = false;
let captureSequence = 0;
let appIsQuitting = false;
let hotkeyInfo = { accelerator: '', fallback: false, requested: DEFAULT_HOTKEY };

/* --------------------------------- Paths ---------------------------------- */

function resourcePath(...parts: string[]): string {
  return app.isPackaged ? path.join(process.resourcesPath, ...parts) : path.join(app.getAppPath(), ...parts);
}

function rendererFile(name: string): string {
  return path.join(app.getAppPath(), 'dist', 'renderer', name);
}

function devServerUrl(): string | null {
  const url = process.env.MIYO_DEV_URL;
  return url && /^https?:\/\//.test(url) ? url.replace(/\/+$/, '') : null;
}

function preloadPath(name: 'reader' | 'overlay'): string {
  return path.join(__dirname, '..', 'preload', `${name}.cjs`);
}

function setupIconPath(): void {
  const candidates = app.isPackaged
    ? [resourcePath('icon.png'), resourcePath('icon.ico')]
    : [path.join(app.getAppPath(), 'build', 'icon.png'), path.join(app.getAppPath(), 'build', 'icon.ico')];
  iconPath = candidates.find((p) => fs.existsSync(p)) || '';
  // The tray uses a simpler clover-only mark so it stays legible at 32 px.
  const trayCandidates = app.isPackaged
    ? [resourcePath('tray-32.png'), iconPath]
    : [path.join(app.getAppPath(), 'build', 'tray-32.png'), iconPath];
  trayIconPath = trayCandidates.find((p) => p && fs.existsSync(p)) || iconPath;
  // The window/taskbar icon is the standalone four-leaf clover mark so it
  // stays legible at taskbar sizes. The full 見読 icon remains on the
  // installer and the app shortcuts.
  const taskbarCandidates = app.isPackaged
    ? [resourcePath('taskbar-icon.ico'), resourcePath('taskbar-icon.png'), iconPath]
    : [
        path.join(app.getAppPath(), 'build', 'taskbar-icon.ico'),
        path.join(app.getAppPath(), 'build', 'taskbar-icon.png'),
        iconPath,
      ];
  taskbarIconPath = taskbarCandidates.find((p) => p && fs.existsSync(p)) || iconPath;
}

const LEGACY_PROFILE_NAME = 'Yomu';

/**
 * Carry the old Yomu profile (settings, encrypted key, saved readings, Jisho
 * cache) into Miyo's profile on first launch after the rename. A custom
 * --user-data-dir (used by tests and portable diagnostics) is left untouched.
 */
function migrateLegacyProfile(): void {
  try {
    if (
      app.commandLine.hasSwitch('user-data-dir') ||
      process.argv.some((arg) => arg.startsWith('--user-data-dir'))
    ) {
      return;
    }
    const legacy = path.join(app.getPath('appData'), LEGACY_PROFILE_NAME);
    const current = app.getPath('userData');
    if (path.resolve(legacy) === path.resolve(current)) return;
    if (!fs.existsSync(legacy) || fs.existsSync(path.join(current, 'config.json'))) return;
    fs.mkdirSync(current, { recursive: true });
    // Local Storage carries the library, reading prefs and last-session text.
    for (const item of ['config.json', 'jisho-cache.json', 'Local Storage']) {
      const src = path.join(legacy, item);
      const dest = path.join(current, item);
      if (fs.existsSync(src) && !fs.existsSync(dest)) {
        fs.cpSync(src, dest, { recursive: true, force: false, errorOnExist: false });
      }
    }
    console.log('[main] Migrated legacy profile data from', legacy, 'to', current);
  } catch (err) {
    console.warn('[main] Could not migrate legacy profile data:', err);
  }
}

/* ------------------------------- Settings --------------------------------- */

function currentSettings(): PublicSettings {
  return config.publicSettings(hotkeyInfo.accelerator, hotkeyInfo.fallback, hotkeyInfo.requested);
}

function broadcastSettings(): void {
  sendToReader('settings:changed', currentSettings());
}

function applyAlwaysOnTop(): void {
  if (!readerWin || readerWin.isDestroyed()) return;
  try {
    if (config.alwaysOnTop) readerWin.setAlwaysOnTop(true, 'screen-saver');
    else readerWin.setAlwaysOnTop(false);
  } catch {
    try {
      readerWin.setAlwaysOnTop(config.alwaysOnTop);
    } catch {
      /* ignore */
    }
  }
}

function applyLoginItem(): void {
  if (!app.isPackaged) return;
  try {
    app.setLoginItemSettings({
      openAtLogin: config.launchAtLogin,
      path: app.getPath('exe'),
      args: [],
    });
  } catch (err) {
    console.warn('[main] Could not update launch-at-login:', err);
  }
}

/* ------------------------------ Reader window ----------------------------- */

function desiredReaderSize(workArea: { width: number; height: number }): { width: number; height: number } {
  const saved = config.readerBounds;
  let width = saved?.width || READER_DEFAULT_WIDTH;
  let height = saved?.height || READER_DEFAULT_HEIGHT;
  const maxW = Math.max(640, workArea.width - 16);
  const maxH = Math.max(480, workArea.height - 16);
  width = Math.min(Math.max(width, Math.min(READER_MIN_WIDTH, maxW)), maxW);
  height = Math.min(Math.max(height, Math.min(READER_MIN_HEIGHT, maxH)), maxH);
  return { width: Math.round(width), height: Math.round(height) };
}

function centeredBounds(display: Display): Electron.Rectangle {
  const size = desiredReaderSize(display.workArea);
  const work = display.workArea;
  return {
    x: Math.round(work.x + (work.width - size.width) / 2),
    y: Math.round(work.y + (work.height - size.height) / 2),
    width: size.width,
    height: size.height,
  };
}

function boundsNearSelection(display: Display, selection: { x: number; y: number; width: number; height: number }): Electron.Rectangle {
  const work = display.workArea;
  const size = desiredReaderSize(work);
  const sel = {
    x: display.bounds.x + selection.x,
    y: display.bounds.y + selection.y,
    width: selection.width,
    height: selection.height,
  };
  const gap = 14;
  const clampX = (x: number) => Math.min(Math.max(x, work.x), work.x + work.width - size.width);
  const clampY = (y: number) => Math.min(Math.max(y, work.y), work.y + work.height - size.height);

  // Right of the selection.
  const rightX = sel.x + sel.width + gap;
  if (rightX + size.width <= work.x + work.width) {
    return { x: Math.round(rightX), y: Math.round(clampY(sel.y - 10)), ...size };
  }
  // Left of the selection.
  const leftX = sel.x - size.width - gap;
  if (leftX >= work.x) {
    return { x: Math.round(leftX), y: Math.round(clampY(sel.y - 10)), ...size };
  }
  // Below the selection.
  const belowY = sel.y + sel.height + gap;
  if (belowY + size.height <= work.y + work.height) {
    return { x: Math.round(clampX(sel.x + (sel.width - size.width) / 2)), y: Math.round(belowY), ...size };
  }
  // Above the selection.
  const aboveY = sel.y - size.height - gap;
  if (aboveY >= work.y) {
    return { x: Math.round(clampX(sel.x + (sel.width - size.width) / 2)), y: Math.round(aboveY), ...size };
  }
  return centeredBounds(display);
}

async function createReaderWindow(): Promise<void> {
  const primary = screen.getPrimaryDisplay();
  const bounds = centeredBounds(primary);
  readerRendererReady = false;
  queuedRendererMessages = [];

  readerWin = new BrowserWindow({
    x: bounds.x,
    y: bounds.y,
    width: bounds.width,
    height: bounds.height,
    minWidth: 760,
    minHeight: 540,
    show: false,
    frame: false,
    transparent: true,
    backgroundColor: '#00000000',
    hasShadow: false,
    resizable: true,
    maximizable: false,
    fullscreenable: false,
    skipTaskbar: false,
    title: 'Miyo',
    icon: taskbarIconPath || iconPath || undefined,
    webPreferences: {
      preload: preloadPath('reader'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      spellcheck: false,
      webSecurity: true,
    },
  });
  applyAlwaysOnTop();
  readerWin.setMenuBarVisibility(false);
  if (taskbarIconPath || iconPath) {
    try {
      readerWin.setIcon(taskbarIconPath || iconPath);
    } catch {
      /* ignore */
    }
  }

  readerWin.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:\/\//i.test(url)) void shell.openExternal(url);
    return { action: 'deny' };
  });
  readerWin.webContents.on('will-navigate', (event, url) => {
    const dev = devServerUrl();
    const current = readerWin?.webContents.getURL() || '';
    if (url !== current && !(dev && url.startsWith(dev))) {
      event.preventDefault();
      if (/^https?:\/\//i.test(url)) void shell.openExternal(url);
    }
  });

  readerWin.webContents.on('did-start-loading', () => {
    readerRendererReady = false;
  });
  readerWin.webContents.on('did-finish-load', () => {
    readerRendererReady = true;
    const queued = queuedRendererMessages;
    queuedRendererMessages = [];
    for (const message of queued) {
      readerWin?.webContents.send(message.channel, message.payload);
    }
  });
  readerWin.webContents.on('render-process-gone', (_event, details) => {
    console.error('[reader] Renderer crashed:', details.reason);
    readerRendererReady = false;
    if (!appIsQuitting && readerWin && !readerWin.isDestroyed()) {
      void readerWin.loadURL('about:blank').catch(() => undefined);
      void loadReaderPage();
    }
  });

  let suppressBoundsSave = false;
  let suppressTimer: NodeJS.Timeout | null = null;
  const markProgrammaticBounds = () => {
    suppressBoundsSave = true;
    if (suppressTimer) clearTimeout(suppressTimer);
    suppressTimer = setTimeout(() => {
      suppressBoundsSave = false;
      suppressTimer = null;
    }, 350);
  };
  readerWin.on('resized', () => {
    if (suppressBoundsSave || phase !== 'idle' || !readerWin || readerWin.isDestroyed()) return;
    const [width, height] = readerWin.getSize();
    if (width >= 700 && height >= 500) config.setReaderBounds({ width, height });
  });

  readerWin.on('close', (event) => {
    if (appIsQuitting) return;
    event.preventDefault();
    hideReaderToTray();
  });

  readerWin.on('closed', () => {
    readerWin = null;
  });

  readerWin.once('ready-to-show', () => {
    const startHidden = config.startInTray || process.argv.includes('--tray');
    if (!startHidden) {
      showReaderWindow();
    }
  });

  // Stash helpers on the window for later placement.
  (readerWin as unknown as { __markProgrammatic?: () => void }).__markProgrammatic = markProgrammaticBounds;

  readerLoadPromise = loadReaderPage();

  readerWin.webContents.on('before-input-event', (event, input) => {
    if (input.type !== 'keyDown') return;
    const isDevTools =
      (input.key === 'F12') ||
      (input.control && input.shift && input.key.toLowerCase() === 'i');
    if (isDevTools && !app.isPackaged) {
      readerWin?.webContents.toggleDevTools();
      event.preventDefault();
    }
  });

  await readerLoadPromise;
}

async function loadReaderPage(): Promise<void> {
  if (!readerWin) return;
  const dev = devServerUrl();
  try {
    if (dev) await readerWin.loadURL(`${dev}/`);
    else await readerWin.loadFile(rendererFile('index.html'));
  } catch (err) {
    // During tests / previous instance the page can fail transiently; surface in logs only.
    console.error('[reader] Failed to load page:', err);
  }
}

function markReaderBoundsProgrammatic(): void {
  (readerWin as unknown as { __markProgrammatic?: () => void } | null)?.__markProgrammatic?.();
}

function showReaderWindow(): void {
  if (!readerWin || readerWin.isDestroyed()) return;
  if (readerWin.isMinimized()) readerWin.restore();
  applyAlwaysOnTop();
  readerWin.show();
  readerWin.focus();
}

function hideReaderToTray(): void {
  if (!readerWin || readerWin.isDestroyed()) return;
  readerWin.hide();
  if (tray && !trayHintShown) {
    trayHintShown = true;
    try {
      tray.displayBalloon({
        iconType: 'info',
        title: 'Miyo is still running',
        content: `Press ${hotkeyLabel()} anywhere to read Japanese. Right-click the tray icon to quit.`,
      });
    } catch {
      /* ignore */
    }
  }
}

function sendToReader(channel: string, payload: unknown): void {
  if (!readerWin || readerWin.isDestroyed()) return;
  if (readerRendererReady) {
    readerWin.webContents.send(channel, payload);
  } else {
    queuedRendererMessages.push({ channel, payload });
    // Only capture-related messages are worth queueing during a reload; dedupe the latest per channel.
    if (queuedRendererMessages.length > 12) {
      const latestByChannel = new Map<string, { channel: string; payload: unknown }>();
      for (const m of queuedRendererMessages) latestByChannel.set(m.channel, m);
      queuedRendererMessages = [...latestByChannel.values()];
    }
  }
}

/* ---------------------------------- Tray ---------------------------------- */

function hotkeyLabel(): string {
  if (!hotkeyInfo.accelerator) return 'the Capture button';
  return hotkeyInfo.accelerator.replace(/Control/g, 'Ctrl').replace(/\+/g, ' + ');
}

function updaterMenuItems(): MenuItemConstructorOptions[] {
  const current = getUpdateState();
  if (current.status === 'downloaded') {
    return [
      {
        label: `Restart to install Miyo ${current.latestVersion ?? ''}`.trim(),
        click: () => {
          appIsQuitting = true;
          if (!installUpdate()) appIsQuitting = false;
        },
      },
    ];
  }
  if (!current.canCheck) return [];
  const busy = current.status === 'checking' || current.status === 'downloading' || current.status === 'available';
  return [
    {
      label:
        current.status === 'checking'
          ? 'Checking for updates…'
          : current.status === 'downloading'
            ? `Downloading Miyo ${current.latestVersion ?? ''}…`
            : 'Check for updates…',
      enabled: !busy,
      click: () => {
        void checkForUpdates(true);
      },
    },
  ];
}

function rebuildTrayMenu(): void {
  if (!tray) return;
  const updateItems = updaterMenuItems();
  const template: MenuItemConstructorOptions[] = [
    {
      label: `Read Japanese text${hotkeyInfo.accelerator ? `  (${hotkeyLabel()})` : ''}`,
      click: () => {
        if (phase === 'idle') startSelection();
        else if (phase === 'processing') showReaderWindow();
      },
    },
    {
      label: 'Show Miyo',
      click: () => showReaderWindow(),
    },
    {
      label: 'Settings…',
      click: () => {
        showReaderWindow();
        sendToReader('menu:action', 'open-settings');
      },
    },
    { type: 'separator' },
    {
      label: hotkeyInfo.accelerator
        ? `Global shortcut: ${hotkeyLabel()}`
        : 'Global shortcut unavailable',
      enabled: false,
    },
    { type: 'separator' },
    {
      label: 'Quit Miyo',
      click: () => {
        appIsQuitting = true;
        app.quit();
      },
    },
  ];
  if (updateItems.length) {
    template.splice(3, 0, ...updateItems, { type: 'separator' });
  }
  const menu = Menu.buildFromTemplate(template);
  tray.setContextMenu(menu);
  tray.setToolTip(
    hotkeyInfo.accelerator
      ? `Miyo — press ${hotkeyLabel()} to read Japanese`
      : 'Miyo — click to open the reader',
  );
}

function handleUpdaterState(next: UpdateState): void {
  sendToReader('updater:state', next);
  if (next.status !== lastUpdaterStatus) {
    lastUpdaterStatus = next.status;
    rebuildTrayMenu();
  }
  if (
    next.status === 'downloaded' &&
    next.latestVersion &&
    updateBalloonVersion !== next.latestVersion
  ) {
    updateBalloonVersion = next.latestVersion;
    try {
      tray?.displayBalloon({
        iconType: 'info',
        title: 'Miyo update ready',
        content: `Restart Miyo to finish installing ${next.latestVersion}.`,
      });
    } catch {
      /* ignore notification failures */
    }
  }
}

function createTray(): void {
  if (tray) return;
  try {
    let image: NativeImage = trayIconPath
      ? nativeImage.createFromPath(trayIconPath)
      : iconPath
        ? nativeImage.createFromPath(iconPath)
        : nativeImage.createEmpty();
    if (!image.isEmpty()) {
      const size = image.getSize();
      if (size.width !== 32 || size.height !== 32) {
        image = image.resize({ width: 32, height: 32, quality: 'best' });
      }
    }
    tray = new Tray(image);
    rebuildTrayMenu();
    tray.on('click', () => showReaderWindow());
    tray.on('double-click', () => showReaderWindow());
  } catch (err) {
    console.warn('[main] Could not create tray icon:', err);
  }
}

/* ------------------------------ Global shortcut --------------------------- */

function registerHotkeys(): void {
  globalShortcut.unregisterAll();
  const preferred = config.hotkey;
  for (const accelerator of hotkeyCandidates(preferred)) {
    try {
      const registered = globalShortcut.register(accelerator, () => onHotkeyPressed());
      if (registered) {
        hotkeyInfo = { accelerator, fallback: accelerator !== preferred, requested: preferred };
        rebuildTrayMenu();
        return;
      }
      console.warn(`[hotkey] Could not register ${accelerator}`);
    } catch (err) {
      console.warn(`[hotkey] Could not register ${accelerator}:`, err);
    }
  }
  hotkeyInfo = { accelerator: '', fallback: true, requested: preferred };
  rebuildTrayMenu();
}

function onHotkeyPressed(): void {
  if (phase === 'selecting') {
    cancelSelection();
    return;
  }
  if (phase === 'processing') {
    // Let the current capture finish instead of losing it.
    return;
  }
  startSelection();
}

/* ------------------------------ Selection overlay ------------------------- */

function isCursorDisplay(display: Display, cursorDisplay: Display): boolean {
  return display.id === cursorDisplay.id;
}

async function startSelection(): Promise<void> {
  if (phase !== 'idle') return;
  if (!readerWin || readerWin.isDestroyed()) return;
  phase = 'selecting';
  readerWasVisibleBeforeOverlay = !!readerWin.isVisible() && !readerWin.isMinimized();
  readerWin.hide();

  const displays = screen.getAllDisplays();
  const cursorDisplay = screen.getDisplayNearestPoint(screen.getCursorScreenPoint());
  overlayClosing = false;
  overlayWindows = [];
  overlayMeta = new Map();
  const dev = devServerUrl();
  let cursorOverlay: BrowserWindow | null = null;

  for (const display of displays) {
    const win = new BrowserWindow({
      x: display.bounds.x,
      y: display.bounds.y,
      width: display.bounds.width,
      height: display.bounds.height,
      show: false,
      frame: false,
      transparent: true,
      backgroundColor: '#00000000',
      hasShadow: false,
      resizable: false,
      movable: false,
      minimizable: false,
      maximizable: false,
      fullscreenable: false,
      skipTaskbar: true,
      focusable: true,
      alwaysOnTop: true,
      enableLargerThanScreen: false,
      title: 'Miyo — Select Japanese text',
      webPreferences: {
        preload: preloadPath('overlay'),
        contextIsolation: true,
        nodeIntegration: false,
        sandbox: true,
        spellcheck: false,
      },
    });
    // Windows clamps a newly created window to the work area (excluding the
    // taskbar). Re-applying the display bounds makes the overlay cover the
    // whole monitor, including the taskbar edge.
    win.setBounds({
      x: display.bounds.x,
      y: display.bounds.y,
      width: display.bounds.width,
      height: display.bounds.height,
    });
    try {
      win.setAlwaysOnTop(true, 'screen-saver');
    } catch {
      win.setAlwaysOnTop(true);
    }
    win.setMenuBarVisibility(false);
    win.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true });
    overlayWindows.push(win);
    overlayMeta.set(win.webContents.id, { displayId: display.id, cursorDisplayId: cursorDisplay.id });

    win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
    win.webContents.on('will-navigate', (event) => event.preventDefault());

    win.on('close', (event) => {
      if (overlayClosing || appIsQuitting) return;
      event.preventDefault();
      cancelSelection();
    });
    win.on('closed', () => {
      overlayWindows = overlayWindows.filter((w) => w !== win);
    });
    win.on('blur', () => {
      // Keep the overlay focused while selecting, unless another overlay took focus.
      if (phase === 'selecting' && !overlayClosing && !appIsQuitting) {
        const focused = overlayWindows.find((w) => w.isFocused());
        if (!focused && cursorOverlay && !cursorOverlay.isDestroyed()) {
          setTimeout(() => {
            if (phase === 'selecting' && cursorOverlay && !cursorOverlay.isDestroyed()) cursorOverlay.focus();
          }, 30);
        }
      }
    });

    win.once('ready-to-show', () => {
      if (phase !== 'selecting' || overlayClosing) return;
      win.showInactive();
      if (isCursorDisplay(display, cursorDisplay)) {
        cursorOverlay = win;
        win.show();
        win.focus();
      }
    });

    const query = { displayId: String(display.id), cursorDisplayId: String(cursorDisplay.id) };
    if (dev) {
      void win.loadURL(`${dev}/overlay.html?displayId=${encodeURIComponent(query.displayId)}&cursorDisplayId=${encodeURIComponent(query.cursorDisplayId)}`);
    } else {
      void win.loadFile(rendererFile('overlay.html'), { query });
    }
  }

  // Fallback: if no overlay became the cursor display for some reason, focus the first one.
  setTimeout(() => {
    if (phase !== 'selecting' || overlayClosing) return;
    if (!cursorOverlay) {
      const target = overlayWindows.find((w) => overlayMeta.get(w.webContents.id)?.displayId === cursorDisplay.id) || overlayWindows[0];
      cursorOverlay = target || null;
      if (target && !target.isDestroyed()) {
        target.show();
        target.focus();
      }
    }
  }, 400);
}

function closeAllOverlays(): void {
  overlayClosing = true;
  const windows = [...overlayWindows];
  overlayWindows = [];
  overlayMeta = new Map();
  for (const win of windows) {
    if (!win.isDestroyed()) win.destroy();
  }
}

function cancelSelection(): void {
  if (phase !== 'selecting') {
    if (phase === 'idle') return;
    return;
  }
  closeAllOverlays();
  phase = 'idle';
  if (readerWasVisibleBeforeOverlay) {
    showReaderWindow();
  }
  sendToReader('capture:cancelled', {});
}

function finishOverlaySelection(selection: { x: number; y: number; width: number; height: number }, displayId: number): void {
  if (phase !== 'selecting') return;
  const display = screen.getAllDisplays().find((d) => d.id === displayId);
  if (!display) {
    cancelSelection();
    return;
  }
  closeAllOverlays();
  const rect = {
    x: Math.max(0, Math.min(selection.x, display.bounds.width)),
    y: Math.max(0, Math.min(selection.y, display.bounds.height)),
    width: Math.max(0, Math.min(selection.width, display.bounds.width - Math.max(0, selection.x))),
    height: Math.max(0, Math.min(selection.height, display.bounds.height - Math.max(0, selection.y))),
  };
  if (rect.width < 8 || rect.height < 8) {
    phase = 'idle';
    if (readerWasVisibleBeforeOverlay) showReaderWindow();
    return;
  }
  void beginCapture(display, rect);
}

/* ------------------------------- Screen capture --------------------------- */

function findScreenSource(
  sources: Electron.DesktopCapturerSource[],
  display: Display,
  displays: Display[],
): Electron.DesktopCapturerSource | null {
  const byDisplayId = sources.find((s) => s.display_id && String(s.display_id) === String(display.id));
  if (byDisplayId) return byDisplayId;
  const index = displays.findIndex((d) => d.id === display.id);
  if (index >= 0 && sources[index]) return sources[index];
  return sources[0] || null;
}

function previewDataUrl(image: NativeImage): string {
  try {
    const size = image.getSize();
    let preview = image;
    if (size.width > 1000) {
      preview = image.resize({ width: 1000, quality: 'good' });
    }
    const jpeg = preview.toJPEG(84);
    return jpeg.length ? `data:image/jpeg;base64,${jpeg.toString('base64')}` : '';
  } catch {
    return '';
  }
}

/**
 * A light RGB unsharp mask (cross kernel). Windows OCR reads small kana and
 * dakuten marks (ジ vs シ, ブ vs フ …) more reliably when glyph edges are
 * crisp, and coloured text/backgrounds keep their contrast because the image
 * stays in colour.
 */
function sharpenRgb(image: NativeImage): NativeImage {
  try {
    const size = image.getSize();
    const { width, height } = size;
    if (width < 3 || height < 3) return image;
    const bitmap = image.toBitmap(); // BGRA, premultiplied
    if (bitmap.length < width * height * 4) return image;
    const source = Buffer.from(bitmap);
    const row = width * 4;
    // Include the border with clamped neighbours: a flat white selection then
    // becomes a flat light grey instead of a bright frame that OCR can mistake
    // for text. This matches the preparation used for the OCR benchmarks.
    for (let y = 0; y < height; y++) {
      const rowStart = y * row;
      const yUp = Math.max(0, y - 1) * row;
      const yDown = Math.min(height - 1, y + 1) * row;
      for (let x = 0; x < width; x++) {
        const xLeft = Math.max(0, x - 1) * 4;
        const xRight = Math.min(width - 1, x + 1) * 4;
        const xHere = x * 4;
        const i = rowStart + xHere;
        for (let c = 0; c < 3; c++) {
          const value =
            1.75 * source[i + c] -
            0.25 * (source[rowStart + xLeft + c] + source[rowStart + xRight + c] + source[yUp + xHere + c] + source[yDown + xHere + c]);
          bitmap[i + c] = value < 0 ? 0 : value > 255 ? 255 : Math.round(value);
        }
      }
    }
    return nativeImage.createFromBitmap(bitmap, { width, height });
  } catch {
    return image;
  }
}

function prepareImageForOcr(image: NativeImage): { image: NativeImage; width: number; height: number } {
  const size = image.getSize();
  const maxDim = Math.max(size.width, size.height);
  if (!maxDim) return { image, width: size.width, height: size.height };

  // Use as much of the engine's resolution budget (2600 px on the long edge) as
  // possible. Small captures — game dialogue, browser text at 100% zoom — are
  // scaled up aggressively so small kana and dakuten survive OCR. Larger
  // captures are scaled down to fit the same limit.
  const scale = Math.max(0.2, Math.min(6, SCREEN_OCR_MAX_DIMENSION / maxDim));
  let prepared = image;
  if (Math.abs(scale - 1) >= 0.01) {
    prepared = image.resize({
      width: Math.max(1, Math.round(size.width * scale)),
      height: Math.max(1, Math.round(size.height * scale)),
      quality: 'best',
    });
  }
  prepared = sharpenRgb(prepared);
  return { image: prepared, ...prepared.getSize() };
}

interface CapturedRegion {
  preview: string;
  prepared: { image: NativeImage; width: number; height: number };
}

async function captureScreenRegion(
  display: Display,
  selection: { x: number; y: number; width: number; height: number },
): Promise<CapturedRegion> {
  const targetSize = {
    width: Math.max(1, Math.round(display.size.width * display.scaleFactor)),
    height: Math.max(1, Math.round(display.size.height * display.scaleFactor)),
  };
  const sources = await desktopCapturer.getSources({
    types: ['screen'],
    thumbnailSize: targetSize,
    fetchWindowIcons: false,
  });
  const source = findScreenSource(sources, display, screen.getAllDisplays());
  if (!source || source.thumbnail.isEmpty()) {
    throw new OcrError('Could not capture this screen. Try again.', 'CAPTURE_FAILED');
  }
  const full = source.thumbnail;
  const fullSize = full.getSize();
  if (fullSize.width < 8 || fullSize.height < 8) {
    throw new OcrError('Could not capture this screen. Try again.', 'CAPTURE_FAILED');
  }
  const scaleX = fullSize.width / display.size.width;
  const scaleY = fullSize.height / display.size.height;
  const cropX = Math.max(0, Math.round(selection.x * scaleX));
  const cropY = Math.max(0, Math.round(selection.y * scaleY));
  const cropW = Math.min(fullSize.width - cropX, Math.max(1, Math.round(selection.width * scaleX)));
  const cropH = Math.min(fullSize.height - cropY, Math.max(1, Math.round(selection.height * scaleY)));
  if (cropW < 4 || cropH < 4) {
    throw new OcrError('That selection was too small to read.', 'CAPTURE_TOO_SMALL');
  }
  const cropped = full.crop({ x: cropX, y: cropY, width: cropW, height: cropH });
  const prepared = prepareImageForOcr(cropped);
  const debugDir = process.env.MIYO_OCR_DEBUG_DIR;
  if (debugDir) {
    try {
      fs.mkdirSync(debugDir, { recursive: true });
      const stamp = `${Date.now()}`;
      fs.writeFileSync(path.join(debugDir, `crop-${stamp}.png`), cropped.toPNG());
      fs.writeFileSync(path.join(debugDir, `prepared-${stamp}.png`), prepared.image.toPNG());
      fs.writeFileSync(path.join(debugDir, `full-${stamp}.png`), full.toPNG());
    } catch (err) {
      console.warn('[ocr] Could not write debug images:', err);
    }
  }
  return {
    preview: previewDataUrl(cropped),
    prepared,
  };
}

function showReaderAtBounds(bounds: Electron.Rectangle): Promise<void> {
  if (!readerWin || readerWin.isDestroyed()) return Promise.resolve();
  const win = readerWin;
  markReaderBoundsProgrammatic();
  win.setBounds(bounds);
  // On mixed-DPI multi-monitor setups Windows/Electron scales the first
  // setBounds by the DPI of the display the window is leaving. Re-applying the
  // same bounds after the window has moved lands on the intended geometry.
  return new Promise((resolve) => {
    setTimeout(() => {
      if (win.isDestroyed()) {
        resolve();
        return;
      }
      win.setBounds(bounds);
      applyAlwaysOnTop();
      showReaderWindow();
      resolve();
    }, 85);
  });
}

async function beginCapture(display: Display, selection: { x: number; y: number; width: number; height: number }): Promise<void> {
  phase = 'processing';
  const sequence = ++captureSequence;
  const startedAt = Date.now();
  const capturedAt = Date.now();
  const baseInfo: CaptureInfo = {
    source: 'screen',
    displayId: display.id,
    selection: { ...selection },
    capturedAt,
  };
  const bounds = boundsNearSelection(display, selection);

  // Let the overlay disappear from the compositor before taking the screenshot.
  await new Promise((resolve) => setTimeout(resolve, OVERLAY_FADE_MS));

  let shot: CapturedRegion;
  try {
    shot = await captureScreenRegion(display, selection);
  } catch (err) {
    if (sequence !== captureSequence || appIsQuitting) return;
    const message = err instanceof Error ? err.message : 'Could not read that selection.';
    const code = err instanceof OcrError ? err.code : 'CAPTURE_FAILED';
    await showReaderAtBounds(bounds);
    if (sequence !== captureSequence || appIsQuitting) return;
    phase = 'idle';
    sendToReader('capture:result', { ok: false, error: message, code, info: baseInfo } satisfies CaptureResultPayload);
    return;
  }

  if (sequence !== captureSequence || appIsQuitting) return;

  const loadingInfo: CaptureInfo = {
    ...baseInfo,
    imageDataUrl: shot.preview,
    durationMs: Date.now() - startedAt,
  };
  await showReaderAtBounds(bounds);
  if (sequence !== captureSequence || appIsQuitting) return;
  sendToReader('capture:processing', { info: loadingInfo, imageDataUrl: shot.preview });

  const tempPath = path.join(app.getPath('temp'), `miyo-capture-${crypto.randomUUID()}.png`);
  let raw: Awaited<ReturnType<typeof recognizeImageFile>>;
  try {
    fs.writeFileSync(tempPath, shot.prepared.image.toPNG());
    raw = await recognizeImageFile(tempPath, config.ocrLanguage);
  } catch (err) {
    if (sequence !== captureSequence || appIsQuitting) return;
    phase = 'idle';
    const message = err instanceof Error ? err.message : 'Could not read that selection.';
    const code = err instanceof OcrError ? err.code : 'OCR_FAILED';
    sendToReader('capture:result', {
      ok: false,
      error: message,
      code,
      info: { ...loadingInfo, durationMs: Date.now() - startedAt },
    } satisfies CaptureResultPayload);
    return;
  } finally {
    try {
      fs.unlinkSync(tempPath);
    } catch {
      /* ignore */
    }
  }

  if (sequence !== captureSequence || appIsQuitting) return;

  const clean = cleanOcrResult(raw);
  const durationMs = Date.now() - startedAt;
  phase = 'idle';

  if (!clean.text.trim()) {
    sendToReader('capture:result', {
      ok: false,
      code: clean.hasJapanese ? 'EMPTY_OCR' : 'NO_JAPANESE',
      error: clean.hasJapanese
        ? 'No readable text was found in that selection. Try a tighter selection, or fix the text manually.'
        : 'No Japanese text was recognised. Make the selection a little tighter around the text and try again, or type it manually.',
      info: { ...loadingInfo, imageDataUrl: shot.preview, ocrText: '', ocrLineCount: 0, ocrEngine: raw.engine, durationMs },
    } satisfies CaptureResultPayload);
    return;
  }

  const info: CaptureInfo = {
    ...baseInfo,
    imageDataUrl: shot.preview,
    ocrText: clean.text,
    ocrLineCount: clean.lineCount,
    ocrEngine: raw.engine,
    durationMs,
  };
  sendToReader('capture:result', { ok: true, text: clean.text, info } satisfies CaptureResultPayload);
}

/* ----------------------------------- IPC ---------------------------------- */

function isReaderSender(event: IpcMainInvokeEvent | IpcMainEvent): boolean {
  return !!readerWin && !readerWin.isDestroyed() && event.sender.id === readerWin.webContents.id;
}

function registerIpc(): void {
  ipcMain.handle('app:bootstrap', async (event): Promise<BootstrapInfo> => {
    if (!isReaderSender(event)) throw new Error('Unauthorized');
    const ocr = await getOcrStatus();
    return {
      settings: currentSettings(),
      ocr,
      version: app.getVersion(),
      platform: process.platform,
      isPackaged: app.isPackaged,
      paths: { userData: app.getPath('userData') },
    };
  });

  ipcMain.handle('settings:update', async (event, patch: SettingsPatch) => {
    if (!isReaderSender(event)) throw new Error('Unauthorized');
    const safePatch: SettingsPatch = {};
    if (patch && typeof patch === 'object') {
      if (typeof patch.provider === 'string') safePatch.provider = patch.provider;
      if (typeof patch.baseUrl === 'string') safePatch.baseUrl = normalizeBaseUrl(patch.baseUrl);
      if (typeof patch.model === 'string') safePatch.model = patch.model;
      if (typeof patch.hotkey === 'string') safePatch.hotkey = patch.hotkey;
      if (typeof patch.ttsModel === 'string') safePatch.ttsModel = patch.ttsModel;
      if (typeof patch.ttsSpeaker === 'number') safePatch.ttsSpeaker = patch.ttsSpeaker;
      if (typeof patch.ttsSpeed === 'number') safePatch.ttsSpeed = patch.ttsSpeed;
      if (typeof patch.alwaysOnTop === 'boolean') safePatch.alwaysOnTop = patch.alwaysOnTop;
      if (typeof patch.launchAtLogin === 'boolean') safePatch.launchAtLogin = patch.launchAtLogin;
      if (typeof patch.startInTray === 'boolean') safePatch.startInTray = patch.startInTray;
    }
    config.update(safePatch);
    if (safePatch.hotkey !== undefined) registerHotkeys();
    if (safePatch.alwaysOnTop !== undefined) applyAlwaysOnTop();
    if (safePatch.launchAtLogin !== undefined) applyLoginItem();
    if (
      safePatch.ttsModel !== undefined ||
      safePatch.ttsSpeaker !== undefined ||
      safePatch.ttsSpeed !== undefined
    ) {
      sendToReader('tts:state', tts.getState());
    }
    const settings = currentSettings();
    broadcastSettings();
    return settings;
  });

  ipcMain.handle('hotkeys:recording', async (event, active: unknown) => {
    if (!isReaderSender(event)) throw new Error('Unauthorized');
    if (active === true) {
      // Suspend global shortcuts while the settings recorder listens, so
      // pressing the current shortcut records it instead of opening capture.
      globalShortcut.unregisterAll();
    } else {
      registerHotkeys();
    }
  });

  ipcMain.handle('settings:set-key', async (event, key: unknown) => {
    if (!isReaderSender(event)) throw new Error('Unauthorized');
    if (typeof key !== 'string') throw new Error('Invalid API key.');
    config.setApiKey(key.replace(/\s+/g, ''));
    const settings = currentSettings();
    broadcastSettings();
    return settings;
  });

  ipcMain.handle('settings:clear-key', async (event) => {
    if (!isReaderSender(event)) throw new Error('Unauthorized');
    config.clearApiKey();
    const settings = currentSettings();
    broadcastSettings();
    return settings;
  });

  ipcMain.handle('ai:test', async (event): Promise<AiTestResult> => {
    if (!isReaderSender(event)) throw new Error('Unauthorized');
    return ai.testConnection();
  });

  ipcMain.handle('updater:state', async (event): Promise<UpdateState> => {
    if (!isReaderSender(event)) throw new Error('Unauthorized');
    return getUpdateState();
  });

  ipcMain.handle('updater:check', async (event): Promise<UpdateState> => {
    if (!isReaderSender(event)) throw new Error('Unauthorized');
    return checkForUpdates(true);
  });

  ipcMain.handle('updater:install', async (event): Promise<void> => {
    if (!isReaderSender(event)) throw new Error('Unauthorized');
    if (!installUpdate()) throw new Error('No update is ready to install yet.');
    appIsQuitting = true;
  });

  ipcMain.handle('text:tokenize', async (event, text: unknown): Promise<TokenizedText> => {
    if (!isReaderSender(event)) throw new Error('Unauthorized');
    if (typeof text !== 'string') throw new Error('Invalid text.');
    return tokenizeText(text.slice(0, 60000));
  });

  ipcMain.handle('jisho:lookup', async (event, term: unknown) => {
    if (!isReaderSender(event)) throw new Error('Unauthorized');
    if (typeof term !== 'string') return { ok: false, error: 'Invalid lookup term.' };
    return jisho.lookup(term);
  });

  ipcMain.on('jisho:prefetch', (event, terms: unknown) => {
    if (!isReaderSender(event)) return;
    if (!Array.isArray(terms)) return;
    const clean = terms.filter((t): t is string => typeof t === 'string').slice(0, 60);
    jisho.prefetch(clean);
  });

  ipcMain.handle(
    'ai:overview',
    async (event, payload: { text?: unknown; sentences?: unknown }) => {
      if (!isReaderSender(event)) throw new Error('Unauthorized');
      const text = typeof payload?.text === 'string' ? payload.text : '';
      const sentences = Array.isArray(payload?.sentences)
        ? (payload.sentences as unknown[]).filter((s): s is string => typeof s === 'string')
        : [];
      return ai.overview({ text, sentences });
    },
  );

  ipcMain.handle(
    'ai:sentence',
    async (
      event,
      payload: {
        passage?: unknown;
        sentenceIndex?: unknown;
        sentence?: unknown;
        contextBefore?: unknown;
        contextAfter?: unknown;
        tokens?: unknown;
      },
    ) => {
      if (!isReaderSender(event)) throw new Error('Unauthorized');
      const tokens = Array.isArray(payload?.tokens)
        ? (payload.tokens as Array<Record<string, unknown>>)
            .filter((t) => t && Number.isInteger(Number(t.i)))
            .slice(0, 160)
            .map((t) => ({
              i: Number(t.i),
              surface: String(t.surface ?? ''),
              base: String(t.base ?? ''),
              reading: String(t.reading ?? ''),
              pos: String(t.pos ?? ''),
              posLabel: String(t.posLabel ?? ''),
            }))
        : [];
      const sentenceIndex = Number(payload?.sentenceIndex) || 0;
      return ai.sentenceDetail({
        passage: typeof payload?.passage === 'string' ? payload.passage.slice(0, 12000) : '',
        sentenceIndex,
        sentence: typeof payload?.sentence === 'string' ? payload.sentence : '',
        contextBefore: typeof payload?.contextBefore === 'string' ? payload.contextBefore.slice(-2000) : '',
        contextAfter: typeof payload?.contextAfter === 'string' ? payload.contextAfter.slice(0, 2000) : '',
        tokens,
      });
    },
  );

  ipcMain.handle('kanji:get', async (event, character: unknown) => {
    if (!isReaderSender(event)) throw new Error('Unauthorized');
    if (typeof character !== 'string') return null;
    return kanji.get(character);
  });

  /**
   * Cache key for a study entry. It includes the mode (word or one kanji), word,
   * reading, surface, part of speech and normalized meanings, so an entry
   * generated from a bare word is not reused once meanings (or a POS label)
   * arrive, and word entries never collide with kanji-sheet entries.
   * Normalization is limited to what cannot change the study content:
   * trimming/collapsing whitespace and lower-casing for comparison.
   */
  function recallCacheKey(input: {
    word: string;
    reading: string;
    surface: string;
    posLabel?: string;
    meanings: string[];
    mode: 'word' | 'kanji';
  }): string {
    return JSON.stringify([
      input.mode,
      input.word,
      input.reading,
      input.surface,
      (input.posLabel ?? '').replace(/\s+/g, ' ').trim().toLowerCase(),
      input.meanings.map((meaning) => meaning.replace(/\s+/g, ' ').trim().toLowerCase()),
    ]);
  }

  ipcMain.handle('ai:recall', async (event, payload: unknown, refresh: unknown) => {
    if (!isReaderSender(event)) throw new Error('Unauthorized');
    if (!payload || typeof payload !== 'object') {
      return { ok: false, code: 'CONFIG', error: 'Invalid recall request.' };
    }
    const raw = payload as Record<string, unknown>;
    const mode: 'word' | 'kanji' = raw.mode === 'kanji' ? 'kanji' : 'word';
    const word = typeof raw.word === 'string' ? raw.word.trim().slice(0, 80) : '';
    const reading = typeof raw.reading === 'string' ? raw.reading.trim().slice(0, 80) : '';
    if (!word || (mode === 'word' && !reading)) {
      return { ok: false, code: 'CONFIG', error: 'Sensei needs a word and reading to build a hook.' };
    }
    if (mode === 'kanji' && extractKanji(word).length !== 1) {
      return { ok: false, code: 'CONFIG', error: 'Sensei needs one kanji to build a recall entry.' };
    }
    const surface = typeof raw.surface === 'string' ? raw.surface.trim().slice(0, 80) || word : word;
    const romaji =
      typeof raw.romaji === 'string' ? raw.romaji.trim().slice(0, 80) || undefined : undefined;
    const posLabel =
      typeof raw.posLabel === 'string'
        ? raw.posLabel.trim().replace(/\s+/g, ' ').slice(0, 60) || undefined
        : undefined;
    // Dictionary meanings are trimmed, collapsed, deduped and capped. They feed
    // both the study entry and the cache key so an entry built without meanings
    // is never reused for the same word with meanings (and vice versa).
    const meanings = Array.isArray(raw.meanings)
      ? Array.from(
          new Set(
            raw.meanings
              .filter((item): item is string => typeof item === 'string')
              .map((item) => item.replace(/\s+/g, ' ').trim().slice(0, 360))
              .filter(Boolean),
          ),
        ).slice(0, 8)
      : [];
    // Deliberately ignore raw.context / raw.contextTranslation: an older
    // renderer may still send them, but recall is a standalone study entry and
    // no sentence or passage may leave the main process.
    const input: RecallRequest = {
      word,
      surface,
      reading: reading || word,
      ...(mode === 'kanji' ? { mode } : {}),
      ...(romaji ? { romaji } : {}),
      ...(posLabel ? { posLabel } : {}),
      meanings,
    };

    const cacheKey = recallCacheKey({ word, reading: reading || word, surface, posLabel, meanings, mode });
    if (!refresh) {
      const cached = recallCache.get(cacheKey);
      if (cached) {
        // Touch on hit so eviction is a true least-recently-used order.
        recallCache.delete(cacheKey);
        recallCache.set(cacheKey, cached);
        return { ok: true, data: cached };
      }
    }

    const chars = mode === 'kanji' ? [word] : extractKanji(`${word} ${surface}`);
    const kanjiContext: RecallKanjiContext[] = chars.map((character) => {
      const info = kanji.get(character)?.info;
      const parts: Array<{ character: string; meaning?: string }> = (info?.components ?? [])
        .slice(0, 8)
        .map((part) => {
          const partInfo = isKanji(part) ? kanji.get(part)?.info : null;
          const meaning = partInfo?.meanings[0] ?? (part === character ? info?.meanings[0] : undefined);
          return { character: part, ...(meaning ? { meaning } : {}) };
        });
      const radical = info?.radical;
      if (radical && radical !== character && !parts.some((part) => part.character === radical)) {
        const radicalInfo = kanji.get(radical)?.info;
        parts.push({
          character: radical,
          ...(radicalInfo?.meanings[0] ? { meaning: radicalInfo.meanings[0] } : {}),
        });
      }
      return {
        character,
        components: parts,
        // Keep enough meanings that the mnemonic can reflect the common senses
        // (e.g. 推 = "push / support", not only "infer").
        meanings: info?.meanings.slice(0, 8) ?? [],
        on: info?.on.slice(0, 6) ?? [],
        kun: info?.kun.slice(0, 6) ?? [],
        ...(mode === 'kanji'
          ? {
              exampleWords: (info?.examples ?? []).slice(0, 6).map((example) => ({
                word: example.word,
                reading: example.reading,
                meaning: example.meaning,
              })),
            }
          : {}),
      };
    });

    const result = await ai.recall({ ...input, kanji: kanjiContext });
    if (result.ok && result.data) {
      recallCache.delete(cacheKey);
      recallCache.set(cacheKey, result.data);
      while (recallCache.size > 80) {
        const oldest = recallCache.keys().next().value;
        if (oldest === undefined) break;
        recallCache.delete(oldest);
      }
    }
    return result;
  });

  ipcMain.handle('tts:state', async (event) => {
    if (!isReaderSender(event)) throw new Error('Unauthorized');
    return tts.getState();
  });

  ipcMain.handle('tts:install', async (event, id: unknown) => {
    if (!isReaderSender(event)) throw new Error('Unauthorized');
    if (typeof id !== 'string') throw new Error('Invalid voice model.');
    const state = await tts.install(id);
    broadcastSettings();
    return state;
  });

  ipcMain.handle('tts:cancel', async (event, id: unknown) => {
    if (!isReaderSender(event)) throw new Error('Unauthorized');
    if (typeof id !== 'string') throw new Error('Invalid voice model.');
    return tts.cancelInstall(id);
  });

  ipcMain.handle('tts:remove', async (event, id: unknown) => {
    if (!isReaderSender(event)) throw new Error('Unauthorized');
    if (typeof id !== 'string') throw new Error('Invalid voice model.');
    const state = await tts.remove(id);
    broadcastSettings();
    return state;
  });

  ipcMain.handle('tts:select', async (event, id: unknown) => {
    if (!isReaderSender(event)) throw new Error('Unauthorized');
    if (typeof id !== 'string') throw new Error('Invalid voice model.');
    const state = await tts.select(id);
    broadcastSettings();
    return state;
  });

  ipcMain.handle('tts:speak', async (event, payload: { text?: unknown }) => {
    if (!isReaderSender(event)) throw new Error('Unauthorized');
    const text = typeof payload?.text === 'string' ? payload.text : '';
    return tts.speak(text);
  });

  ipcMain.handle('reader:start-capture', async (event) => {
    if (!isReaderSender(event)) throw new Error('Unauthorized');
    if (phase === 'idle') void startSelection();
  });

  ipcMain.handle('shell:open-external', async (event, url: unknown) => {
    if (!isReaderSender(event)) throw new Error('Unauthorized');
    if (typeof url === 'string' && /^https?:\/\//i.test(url)) {
      await shell.openExternal(url);
    }
  });

  ipcMain.handle('clipboard:write', async (event, text: unknown) => {
    if (!isReaderSender(event)) throw new Error('Unauthorized');
    if (typeof text === 'string') clipboard.writeText(text);
  });

  ipcMain.handle('reader:show', async (event) => {
    if (!isReaderSender(event)) throw new Error('Unauthorized');
    showReaderWindow();
  });

  ipcMain.handle('reader:hide', async (event) => {
    if (!isReaderSender(event)) throw new Error('Unauthorized');
    hideReaderToTray();
  });

  ipcMain.handle('reader:minimize', async (event) => {
    if (!isReaderSender(event)) throw new Error('Unauthorized');
    if (readerWin && !readerWin.isDestroyed()) readerWin.minimize();
  });

  ipcMain.handle('reader:quit', async (event) => {
    if (!isReaderSender(event)) throw new Error('Unauthorized');
    appIsQuitting = true;
    app.quit();
  });

  ipcMain.handle('shell:language-settings', async (event) => {
    if (!isReaderSender(event)) throw new Error('Unauthorized');
    const uri = process.platform === 'win32' ? 'ms-settings:regionlanguage' : 'x-apple.systempreferences:com.apple.preference.keyboard';
    try {
      await shell.openExternal(uri);
    } catch {
      /* ignore */
    }
  });

  /* ------------------------------ Overlay IPC ----------------------------- */

  ipcMain.handle('overlay:info', async (event) => {
    const meta = overlayMeta.get(event.sender.id);
    if (!meta) throw new Error('Unauthorized');
    const display = screen.getAllDisplays().find((d) => d.id === meta.displayId);
    const cursorDisplayId = meta.cursorDisplayId;
    return {
      id: meta.displayId,
      bounds: display?.bounds ?? { x: 0, y: 0, width: 1920, height: 1080 },
      isCursorDisplay: meta.displayId === cursorDisplayId,
    };
  });

  ipcMain.on('overlay:complete', (event, selection: unknown) => {
    const meta = overlayMeta.get(event.sender.id);
    if (!meta) return;
    if (!selection || typeof selection !== 'object') return;
    const s = selection as Record<string, unknown>;
    const rect = {
      x: Math.max(0, Number(s.x) || 0),
      y: Math.max(0, Number(s.y) || 0),
      width: Math.max(0, Number(s.width) || 0),
      height: Math.max(0, Number(s.height) || 0),
    };
    finishOverlaySelection(rect, meta.displayId);
  });

  ipcMain.on('overlay:cancel', (event) => {
    if (!overlayMeta.has(event.sender.id)) return;
    cancelSelection();
  });
}

/* ---------------------------------- Startup ------------------------------- */

// Run before the single-instance lock/profile initialises so the copied
// Local Storage directory is in place when Chromium opens the profile.
migrateLegacyProfile();
const gotLock = app.requestSingleInstanceLock();
if (!gotLock) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (phase === 'selecting') return;
    showReaderWindow();
  });

  app.whenReady().then(async () => {
    app.setAppUserModelId('com.miyo.reader');
    setupIconPath();
    config = new ConfigStore();
    jisho = new JishoService();
    jisho.setPrefetchListener((query, result) => {
      sendToReader('jisho:result', { query, result });
    });
    ai = new AiService(config);
    tts = new TtsService(config);
    tts.setStateListener((state) => sendToReader('tts:state', state));
    kanji = new KanjiStore(
      app.isPackaged
        ? path.join(process.resourcesPath, 'kanji')
        : path.join(app.getAppPath(), 'resources', 'kanji'),
    );

    Menu.setApplicationMenu(null);
    registerIpc();

    // Warm the tokenizer and OCR status in the background while the window loads.
    void initTokenizer().catch((err) => console.error('[tokenizer] Warm-up failed:', err));
    void getOcrStatus().catch(() => undefined);

    await createReaderWindow();
    createTray();
    registerHotkeys();
    applyLoginItem();
    initUpdater(handleUpdaterState);

    app.on('activate', () => showReaderWindow());
  });

  app.on('before-quit', () => {
    appIsQuitting = true;
    phase = 'idle';
    captureSequence++;
    shutdownLocalOcr();
    closeAllOverlays();
    globalShortcut.unregisterAll();
  });

  app.on('will-quit', () => {
    globalShortcut.unregisterAll();
  });

  app.on('window-all-closed', () => {
    // Stay alive in the tray; Alt+J (or the tray icon) brings Miyo back.
  });
}
