import { BookMarked, Minus, ScanText, Settings2, X } from 'lucide-react';
import { compactHotkey, spokenHotkey } from '../lib/hotkey';
import { Seal } from './Seal';

interface TitleBarProps {
  hotkey: string;
  hotkeyRequested: string;
  hotkeyFallback: boolean;
  savedCount: number;
  captureDisabled?: boolean;
  onLibrary: () => void;
  onSettings: () => void;
  onCapture: () => void;
  onMinimize: () => void;
  onHide: () => void;
}

export function TitleBar({
  hotkey,
  hotkeyRequested,
  hotkeyFallback,
  savedCount,
  captureDisabled = false,
  onLibrary,
  onSettings,
  onCapture,
  onMinimize,
  onHide,
}: TitleBarProps) {
  const compact = compactHotkey(hotkey);
  const spoken = spokenHotkey(hotkey);
  const captureTip = !hotkey
    ? 'Capture Japanese text (global shortcut unavailable)'
    : hotkeyFallback
      ? `Capture Japanese text — ${spokenHotkey(hotkeyRequested)} was taken, so Miyo is using ${spoken}`
      : `Capture Japanese text (${spoken})`;
  const hideTip = hotkey ? `Hide to tray — ${spoken} keeps working` : 'Hide to tray';

  return (
    <header className="titlebar">
      <div className="brand">
        <Seal size="md" />
        <span className="brand-name">Miyo</span>
        <span className="brand-sub">見読 · Japanese reader</span>
      </div>

      <div className="titlebar-tools">
        <button
          type="button"
          className="tb-btn"
          onClick={onLibrary}
          aria-label="Open your vocabulary library"
          data-tip={`Library${savedCount ? ` · ${savedCount} saved` : ''}`}
          data-tip-align="right"
        >
          <BookMarked size={17} strokeWidth={1.9} />
          {savedCount > 0 && <span className="tb-badge">{savedCount > 99 ? '99+' : savedCount}</span>}
        </button>
        <button
          type="button"
          className="tb-btn"
          onClick={onSettings}
          aria-label="Open settings"
          data-tip="Settings"
          data-tip-align="right"
        >
          <Settings2 size={17} strokeWidth={1.9} />
        </button>
        <span className="tb-sep" />
        <button
          type="button"
          className={`capture-btn ${hotkeyFallback && hotkey ? 'is-fallback' : ''}`}
          onClick={onCapture}
          disabled={captureDisabled}
          data-tip={captureTip}
          data-tip-align="right"
          aria-label={captureTip}
        >
          <ScanText size={16} strokeWidth={2.2} />
          <span>Capture</span>
          {compact && <kbd>{compact}</kbd>}
        </button>
        <span className="tb-sep" />
        <button
          type="button"
          className="tb-btn tb-minimize"
          onClick={onMinimize}
          aria-label="Minimize Miyo"
          data-tip="Minimize"
          data-tip-align="right"
        >
          <Minus size={17} strokeWidth={2.2} />
        </button>
        <button
          type="button"
          className="tb-btn tb-close"
          onClick={onHide}
          aria-label="Hide Miyo to the tray"
          data-tip={hideTip}
          data-tip-align="right"
        >
          <X size={17} strokeWidth={2} />
        </button>
      </div>
    </header>
  );
}
