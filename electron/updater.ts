import { app } from 'electron';
import { autoUpdater } from 'electron-updater';
import type { UpdateState } from '../shared/types';

const FIRST_CHECK_DELAY_MS = 7000;
const CHECK_INTERVAL_MS = 4 * 60 * 60 * 1000;
const DISABLED = process.env.MIYO_DISABLE_UPDATER === '1';

let state: UpdateState = {
  status: 'idle',
  currentVersion: app.getVersion(),
  canCheck: false,
};
let notify: ((next: UpdateState) => void) | null = null;
let initialized = false;
let checkInFlight = false;
let timer: NodeJS.Timeout | null = null;
let firstCheckTimer: NodeJS.Timeout | null = null;

function emit(patch: Partial<UpdateState>): void {
  state = { ...state, ...patch };
  notify?.(state);
}

function friendlyError(err: unknown): string {
  const raw = err instanceof Error ? err.message : String(err ?? '');
  if (/ENOTFOUND|ETIMEDOUT|ECONN|EAI_AGAIN|network|socket|fetch failed/i.test(raw)) {
    return 'Couldn’t reach GitHub to check for updates. Check your internet connection and try again.';
  }
  if (/404|not found|latest\.yml|app-update\.yml/i.test(raw)) {
    return 'No update feed was found for this build yet. Try again once a newer release is published.';
  }
  if (/sha512|checksum|verif/i.test(raw)) {
    return 'The downloaded update failed verification. Try again later.';
  }
  const cleaned = raw.replace(/\s+/g, ' ').trim();
  return cleaned ? cleaned.slice(0, 180) : 'Could not check for updates.';
}

/**
 * Wire electron-updater to GitHub Releases. Checks shortly after launch and
 * every few hours; auto-downloads a newer release and installs it silently
 * when the user restarts or quits.
 */
export function initUpdater(onState: (next: UpdateState) => void): void {
  notify = onState;
  state = { status: 'idle', currentVersion: app.getVersion(), canCheck: false };
  notify(state);

  if (!app.isPackaged) {
    emit({
      status: 'disabled',
      canCheck: false,
      message: 'Automatic updates are enabled in the installed app.',
    });
    return;
  }
  if (DISABLED) {
    emit({ status: 'disabled', canCheck: false, message: 'Automatic updates are disabled in this build.' });
    return;
  }
  if (initialized) return;
  initialized = true;

  autoUpdater.autoDownload = true;
  autoUpdater.autoInstallOnAppQuit = process.env.MIYO_UPDATER_NO_AUTO_INSTALL !== '1';
  autoUpdater.allowPrerelease = false;
  autoUpdater.allowDowngrade = false;

  // Local test hook: point the updater at a generic feed instead of GitHub.
  const overrideUrl = process.env.MIYO_UPDATE_URL?.trim();
  if (overrideUrl) {
    autoUpdater.setFeedURL({ provider: 'generic', url: overrideUrl.replace(/\/+$/, '') });
  }

  autoUpdater.on('checking-for-update', () => {
    emit({ status: 'checking', message: 'Checking for updates…' });
  });
  autoUpdater.on('update-available', (info) => {
    emit({
      status: 'available',
      latestVersion: info.version,
      progress: 0,
      message: `Miyo ${info.version} is available — downloading in the background…`,
    });
  });
  autoUpdater.on('update-not-available', (info) => {
    emit({
      status: 'not-available',
      latestVersion: info.version,
      progress: undefined,
      message: 'You’re on the latest version.',
    });
  });
  autoUpdater.on('download-progress', (progress) => {
    const percent = Math.round(progress.percent);
    emit({
      status: 'downloading',
      progress: percent,
      message: `Downloading Miyo ${state.latestVersion ?? ''}… ${percent}%`.replace('  ', ' '),
    });
  });
  autoUpdater.on('update-downloaded', (info) => {
    emit({
      status: 'downloaded',
      latestVersion: info.version,
      progress: 100,
      message: `Miyo ${info.version} is ready — restart to finish installing.`,
    });
  });
  autoUpdater.on('error', (err) => {
    emit({ status: 'error', message: friendlyError(err) });
  });

  emit({ status: 'idle', canCheck: true, message: undefined });
  firstCheckTimer = setTimeout(() => void checkForUpdates(false), FIRST_CHECK_DELAY_MS);
  firstCheckTimer.unref?.();
  timer = setInterval(() => void checkForUpdates(false), CHECK_INTERVAL_MS);
  timer.unref?.();
}

export function getUpdateState(): UpdateState {
  return state;
}

export async function checkForUpdates(manual = true): Promise<UpdateState> {
  if (!initialized) return state;
  if (checkInFlight || state.status === 'downloading' || state.status === 'downloaded') return state;
  checkInFlight = true;
  emit({ status: 'checking', message: 'Checking for updates…' });
  try {
    const result = await autoUpdater.checkForUpdates();
    if (!result && state.status === 'checking') {
      emit({ status: 'error', message: manual ? 'Could not check for updates.' : 'Could not check for updates.' });
    }
  } catch (err) {
    emit({ status: 'error', message: friendlyError(err) });
  } finally {
    checkInFlight = false;
  }
  return state;
}

/** Start silent installation of a downloaded update and relaunch Miyo. */
export function installUpdate(): boolean {
  if (state.status !== 'downloaded') return false;
  // Silent + force-run: no installer wizard, straight back into the new build.
  autoUpdater.quitAndInstall(true, true);
  return true;
}

export function disposeUpdater(): void {
  if (firstCheckTimer) clearTimeout(firstCheckTimer);
  if (timer) clearInterval(timer);
  firstCheckTimer = null;
  timer = null;
}
