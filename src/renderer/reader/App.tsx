import { useCallback, useEffect, useRef, useState } from 'react';
import type {
  BootstrapInfo,
  CaptureInfo,
  CaptureResultPayload,
  OcrStatus,
  PublicSettings,
} from '@shared/types';
import { useReadingSession } from './hooks/useReadingSession';
import {
  applyTheme,
  loadPrefs,
  loadSavedWords,
  persistPrefs,
  persistSavedWords,
  type ReaderPrefs,
  type SavedWord,
} from './lib/storage';
import { primeJisho } from './lib/jishoCache';
import { installNavigationHotkeys } from './lib/navigation';
import { cleanError } from './lib/errors';
import type { SettingsTab, ToastItem } from './types';
import { TitleBar } from './components/TitleBar';
import { WelcomeView } from './components/WelcomeView';
import { LoadingView } from './components/LoadingView';
import { ErrorView } from './components/ErrorView';
import { ReaderView } from './components/ReaderView';
import { SettingsModal } from './components/SettingsModal';
import { LibraryModal } from './components/LibraryModal';
import { TextInputModal } from './components/TextInputModal';
import { ToastStack } from './components/ToastStack';
import { Seal } from './components/Seal';

const SAMPLE_TEXT = '今日はちょっと疲れた。でも、推しの新曲を聴いたら元気が出た！明日も頑張ろう。';

type Stage = 'welcome' | 'loading' | 'error' | 'reader';

type ModalState =
  | { type: 'settings'; tab?: SettingsTab }
  | { type: 'library' }
  | { type: 'paste' }
  | { type: 'edit' }
  | null;

interface ErrorState {
  title: string;
  message: string;
  code?: string;
  info?: CaptureInfo;
  imageDataUrl?: string;
}

interface LoadingState {
  info: CaptureInfo;
  imageDataUrl?: string;
}

function toastId() {
  return Date.now() + Math.floor(Math.random() * 100000);
}

export default function App() {
  const [bootInfo, setBootInfo] = useState<BootstrapInfo | null>(null);
  const [bootError, setBootError] = useState('');
  const [settings, setSettings] = useState<PublicSettings | null>(null);
  const [ocrStatus, setOcrStatus] = useState<OcrStatus | null>(null);
  const [stage, setStage] = useState<Stage>('welcome');
  const [loadingState, setLoadingState] = useState<LoadingState | null>(null);
  const [errorState, setErrorState] = useState<ErrorState | null>(null);
  const [modal, setModal] = useState<ModalState>(null);
  const [welcomeBusy, setWelcomeBusy] = useState<'sample' | 'resume' | null>(null);
  const [prefs, setPrefs] = useState<ReaderPrefs>(() => loadPrefs());
  const [savedWords, setSavedWords] = useState<SavedWord[]>(() => loadSavedWords());
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  useEffect(() => {
    applyTheme(prefs.theme);
  }, [prefs.theme]);

  useEffect(() => {
    installNavigationHotkeys();
  }, []);

  const savedRef = useRef(savedWords);
  useEffect(() => {
    savedRef.current = savedWords;
  }, [savedWords]);

  const notify = useCallback((message: string, kind: 'success' | 'info' | 'error' = 'info') => {
    const id = toastId();
    setToasts((current) => [...current.slice(-2), { id, message, kind }]);
    window.setTimeout(() => {
      setToasts((current) => current.filter((item) => item.id !== id));
    }, kind === 'error' ? 4200 : 2800);
  }, []);

  const reading = useReadingSession(settings);
  const {
    session,
    overview,
    overviewState,
    overviewError,
    details,
    detailLoading,
    detailErrors,
    selectedSentence,
    lastSession,
    loadText,
    resumeLast,
    refreshOverview,
    selectSentence,
    clearSelection,
    retryDetail,
  } = reading;

  const updatePrefs = useCallback((patch: Partial<ReaderPrefs>) => {
    setPrefs((current) => {
      const next = { ...current, ...patch };
      persistPrefs(next);
      return next;
    });
  }, []);

  const toggleSavedWord = useCallback(
    (entry: SavedWord) => {
      const existing = savedRef.current.find((word) => word.id === entry.id);
      const next = existing
        ? savedRef.current.filter((word) => word.id !== entry.id)
        : [{ ...entry, savedAt: Date.now() }, ...savedRef.current];
      savedRef.current = next;
      setSavedWords(next);
      persistSavedWords(next);
      notify(
        existing ? `Removed 「${entry.word}」 from your library` : `Saved 「${entry.word}」 to your library`,
        existing ? 'info' : 'success',
      );
    },
    [notify],
  );

  const removeSavedWord = useCallback(
    (id: string) => {
      const existing = savedRef.current.find((word) => word.id === id);
      const next = savedRef.current.filter((word) => word.id !== id);
      savedRef.current = next;
      setSavedWords(next);
      persistSavedWords(next);
      if (existing) notify(`Removed 「${existing.word}」 from your library`, 'info');
    },
    [notify],
  );

  /* --------------------------------- Boot --------------------------------- */

  useEffect(() => {
    let cancelled = false;
    window.miyo
      .getBootstrap()
      .then((info) => {
        if (cancelled) return;
        setBootInfo(info);
        setSettings(info.settings);
        setOcrStatus(info.ocr);
      })
      .catch((error) => {
        if (cancelled) return;
        setBootError(cleanError(error, 'Miyo could not start properly.'));
      });
    return () => {
      cancelled = true;
    };
  }, []);

  /* ------------------------------ Capture events -------------------------- */

  const handleCaptureResult = useCallback(
    async (payload: CaptureResultPayload) => {
      if (payload.ok && payload.text && payload.info) {
        const result = await loadText(payload.text, { source: 'screen', captureInfo: payload.info });
        if (result.ok) {
          setLoadingState(null);
          setErrorState(null);
          setStage('reader');
        } else if (!result.cancelled) {
          setLoadingState(null);
          setErrorState({
            title: 'That text wouldn’t open',
            message: result.error || 'Miyo could not prepare that text. Please try again.',
            info: payload.info,
            imageDataUrl: payload.info.imageDataUrl,
          });
          setStage('error');
        }
        return;
      }
      const code = payload.code || 'OCR_FAILED';
      const title =
        code === 'NO_JAPANESE' || code === 'EMPTY_OCR'
          ? 'Nothing readable yet'
          : code === 'OCR_LANGUAGE_MISSING'
            ? 'Japanese OCR is missing'
            : 'That capture didn’t work';
      setLoadingState(null);
      setErrorState({
        title,
        message: payload.error || 'Miyo could not read that selection. Please try again.',
        code,
        info: payload.info,
        imageDataUrl: payload.info?.imageDataUrl,
      });
      setStage('error');
    },
    [loadText],
  );

  useEffect(() => {
    const offProcessing = window.miyo.onCaptureProcessing((payload) => {
      setModal(null);
      setErrorState(null);
      setLoadingState({ info: payload.info, imageDataUrl: payload.imageDataUrl || payload.info.imageDataUrl });
      setStage('loading');
    });
    const offResult = window.miyo.onCaptureResult((payload) => {
      void handleCaptureResult(payload);
    });
    const offCancelled = window.miyo.onCaptureCancelled(() => {
      /* The previous view stays mounted when a selection is cancelled. */
    });
    const offSettings = window.miyo.onSettingsChanged((next) => {
      setSettings(next);
    });
    const offJisho = window.miyo.onJishoResult((payload) => {
      primeJisho(payload.query, payload.result);
    });
    const offMenu = window.miyo.onMenuAction((action) => {
      if (action === 'open-settings') setModal({ type: 'settings', tab: 'sensei' });
    });
    return () => {
      offProcessing();
      offResult();
      offCancelled();
      offSettings();
      offJisho();
      offMenu();
    };
  }, [handleCaptureResult]);

  /* -------------------------------- Actions ------------------------------- */

  const closeModal = useCallback(() => setModal(null), []);

  const startCapture = useCallback(() => {
    if (stage === 'loading') return;
    void window.miyo.startCapture();
  }, [stage]);

  const handleSample = async () => {
    if (welcomeBusy) return;
    setWelcomeBusy('sample');
    const result = await loadText(SAMPLE_TEXT, { source: 'manual' });
    setWelcomeBusy(null);
    if (result.ok) {
      setErrorState(null);
      setStage('reader');
    } else if (!result.cancelled) {
      notify(result.error || 'Could not open the sample passage.', 'error');
    }
  };

  const handleResume = async () => {
    if (welcomeBusy) return;
    setWelcomeBusy('resume');
    const result = await resumeLast();
    setWelcomeBusy(null);
    if (result.ok) {
      setErrorState(null);
      setStage('reader');
    } else if (!result.cancelled) {
      notify(result.error || 'There is nothing to resume yet.', 'error');
    }
  };

  const handleTextSubmit = useCallback(
    async (text: string): Promise<{ ok: boolean; error?: string }> => {
      const wasEdit = modal?.type === 'edit';
      const previous = wasEdit ? session : null;
      const result = await loadText(text, {
        source: previous?.source || 'manual',
        captureInfo: previous?.captureInfo,
      });
      if (result.ok) {
        setModal(null);
        setErrorState(null);
        setLoadingState(null);
        setStage('reader');
        return { ok: true };
      }
      return { ok: false, error: result.error || 'Miyo could not open that text.' };
    },
    [loadText, modal?.type, session],
  );

  const handleBackToReading = () => {
    setErrorState(null);
    setStage(session ? 'reader' : 'welcome');
  };

  /* -------------------------------- Rendering ------------------------------ */

  const modalOpen = modal !== null;

  return (
    <>
      <div className="app-viewport">
        <div className="reader-shell">
          {!bootError && settings && ocrStatus && (
            <TitleBar
              hotkey={settings.hotkey}
              hotkeyRequested={settings.hotkeyRequested}
              hotkeyFallback={settings.hotkeyFallback}
              savedCount={savedWords.length}
              captureDisabled={stage === 'loading'}
              onLibrary={() => setModal({ type: 'library' })}
              onSettings={() => setModal({ type: 'settings', tab: 'sensei' })}
              onCapture={startCapture}
              onMinimize={() => void window.miyo.minimizeReader()}
              onHide={() => void window.miyo.hideReader()}
            />
          )}

          <main className="app-body">
            {bootError ? (
              <div className="splash">
                <Seal size="xl" />
                <div className="splash-title">Miyo</div>
                <div className="splash-error">
                  <span>{bootError}</span>
                  <button type="button" className="btn btn-primary" onClick={() => window.location.reload()}>
                    Try again
                  </button>
                </div>
              </div>
            ) : !settings || !ocrStatus ? (
              <div className="splash">
                <Seal size="xl" />
                <div className="splash-title">Miyo</div>
                <div className="splash-sub">
                  <span className="spinner" />
                  Preparing your reading desk…
                </div>
              </div>
            ) : stage === 'loading' ? (
              <LoadingView info={loadingState?.info ?? null} imageDataUrl={loadingState?.imageDataUrl} />
            ) : stage === 'error' && errorState ? (
              <ErrorView
                title={errorState.title}
                message={errorState.message}
                code={errorState.code}
                info={errorState.info}
                imageDataUrl={errorState.imageDataUrl}
                hasSession={!!session}
                onRetryCapture={startCapture}
                onManual={() => setModal({ type: 'paste' })}
                onBack={handleBackToReading}
                onLanguageSettings={() => void window.miyo.openLanguageSettings()}
              />
            ) : stage === 'reader' && session ? (
              <ReaderView
                key={session.id}
                session={session}
                settings={settings}
                prefs={prefs}
                overview={overview}
                overviewState={overviewState}
                overviewError={overviewError}
                details={details}
                detailLoading={detailLoading}
                detailErrors={detailErrors}
                selectedSentence={selectedSentence}
                savedWords={savedWords}
                modalOpen={modalOpen}
                onEditText={() => setModal({ type: 'edit' })}
                onSelectSentence={selectSentence}
                onClearSelection={clearSelection}
                onRefreshOverview={() => void refreshOverview()}
                onRetryDetail={retryDetail}
                onOpenSettings={(tab) => setModal({ type: 'settings', tab: tab ?? 'sensei' })}
                onToggleSave={toggleSavedWord}
                onCardWidthChange={(cardWidth) => updatePrefs({ cardWidth })}
                notify={notify}
              />
            ) : (
              <WelcomeView
                settings={settings}
                ocrStatus={ocrStatus}
                lastSession={lastSession}
                busy={welcomeBusy}
                onSample={() => void handleSample()}
                onResume={() => void handleResume()}
                onPaste={() => setModal({ type: 'paste' })}
                onCapture={startCapture}
                onSettings={(tab) => setModal({ type: 'settings', tab: tab ?? 'sensei' })}
              />
            )}
          </main>
        </div>
      </div>

      {modal?.type === 'settings' && settings && ocrStatus && (
        <SettingsModal
          initialTab={modal.tab ?? 'sensei'}
          settings={settings}
          ocrStatus={ocrStatus}
          version={bootInfo?.version ?? '1.0.0'}
          isPackaged={!!bootInfo?.isPackaged}
          prefs={prefs}
          onPrefsChange={updatePrefs}
          onSettingsChanged={setSettings}
          notify={notify}
          onClose={closeModal}
        />
      )}

      {modal?.type === 'library' && (
        <LibraryModal
          words={savedWords}
          onRemove={removeSavedWord}
          onClose={closeModal}
          senseiConfigured={!!settings?.aiConfigured}
          onOpenSettings={(tab) => setModal({ type: 'settings', tab: tab ?? 'sensei' })}
        />
      )}

      {(modal?.type === 'paste' || modal?.type === 'edit') && (
        <TextInputModal
          key={`${modal.type}-${session?.id ?? 'none'}`}
          mode={modal.type}
          initialText={modal.type === 'edit' ? session?.tokenized.text ?? '' : ''}
          imageDataUrl={modal.type === 'edit' ? session?.captureInfo?.imageDataUrl : undefined}
          onSubmit={handleTextSubmit}
          onClose={closeModal}
        />
      )}

      <ToastStack toasts={toasts} />
    </>
  );
}
