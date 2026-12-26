import { contextBridge, ipcRenderer } from 'electron';
import type {
  AiResult,
  AiTestResult,
  BootstrapInfo,
  CaptureInfo,
  CaptureResultPayload,
  JishoLookupResponse,
  JishoResult,
  KanjiDetail,
  PassageOverview,
  PublicSettings,
  ReaderBridge,
  RecallRequest,
  SentenceDetail,
  SpeakResult,
  SettingsPatch,
  TokenizedText,
  TtsState,
  UpdateState,
  WordRecall,
} from '../shared/types';

function subscribe<T>(channel: string, callback: (payload: T) => void): () => void {
  const listener = (_event: Electron.IpcRendererEvent, payload: T) => callback(payload);
  ipcRenderer.on(channel, listener);
  return () => ipcRenderer.removeListener(channel, listener);
}

const bridge: ReaderBridge = {
  getBootstrap: () => ipcRenderer.invoke('app:bootstrap') as Promise<BootstrapInfo>,
  updateSettings: (patch: SettingsPatch) =>
    ipcRenderer.invoke('settings:update', patch) as Promise<PublicSettings>,
  setApiKey: (key: string) => ipcRenderer.invoke('settings:set-key', key) as Promise<PublicSettings>,
  clearApiKey: () => ipcRenderer.invoke('settings:clear-key') as Promise<PublicSettings>,
  testAi: () => ipcRenderer.invoke('ai:test') as Promise<AiTestResult>,
  getUpdateState: () => ipcRenderer.invoke('updater:state') as Promise<UpdateState>,
  checkForUpdates: () => ipcRenderer.invoke('updater:check') as Promise<UpdateState>,
  installUpdate: () => ipcRenderer.invoke('updater:install') as Promise<void>,
  onUpdateState: (callback: (state: UpdateState) => void) => subscribe('updater:state', callback),
  setHotkeyRecording: (active: boolean) => ipcRenderer.invoke('hotkeys:recording', active) as Promise<void>,
  tokenize: (text: string) => ipcRenderer.invoke('text:tokenize', text) as Promise<TokenizedText>,
  lookupJisho: (term: string) =>
    ipcRenderer.invoke('jisho:lookup', term) as Promise<JishoLookupResponse>,
  prefetchJisho: (terms: string[]) => ipcRenderer.send('jisho:prefetch', terms),
  onJishoResult: (callback: (payload: { query: string; result: JishoResult | null }) => void) =>
    subscribe('jisho:result', callback),
  getKanji: (character: string) =>
    ipcRenderer.invoke('kanji:get', character) as Promise<KanjiDetail | null>,
  aiRecall: (payload: RecallRequest, refresh?: boolean) =>
    ipcRenderer.invoke('ai:recall', payload, !!refresh) as Promise<AiResult<WordRecall>>,
  getTtsState: () => ipcRenderer.invoke('tts:state') as Promise<TtsState>,
  installTtsModel: (id: string) => ipcRenderer.invoke('tts:install', id) as Promise<TtsState>,
  cancelTtsInstall: (id: string) => ipcRenderer.invoke('tts:cancel', id) as Promise<TtsState>,
  removeTtsModel: (id: string) => ipcRenderer.invoke('tts:remove', id) as Promise<TtsState>,
  selectTtsModel: (id: string) => ipcRenderer.invoke('tts:select', id) as Promise<TtsState>,
  onTtsState: (callback: (state: TtsState) => void) => subscribe('tts:state', callback),
  speak: (payload: { text: string; kind?: 'word' | 'sentence' | 'test' }) =>
    ipcRenderer.invoke('tts:speak', payload) as Promise<SpeakResult>,
  aiOverview: (payload: { text: string; sentences: string[] }) =>
    ipcRenderer.invoke('ai:overview', payload) as Promise<AiResult<PassageOverview>>,
  aiSentence: (payload: {
    passage: string;
    sentenceIndex: number;
    sentence: string;
    contextBefore: string;
    contextAfter: string;
    tokens: Array<{ i: number; surface: string; base: string; reading: string; pos: string; posLabel: string }>;
  }) => ipcRenderer.invoke('ai:sentence', payload) as Promise<AiResult<SentenceDetail>>,
  startCapture: () => ipcRenderer.invoke('reader:start-capture') as Promise<void>,
  openExternal: (url: string) => ipcRenderer.invoke('shell:open-external', url) as Promise<void>,
  copyText: (text: string) => ipcRenderer.invoke('clipboard:write', text) as Promise<void>,
  showReader: () => ipcRenderer.invoke('reader:show') as Promise<void>,
  hideReader: () => ipcRenderer.invoke('reader:hide') as Promise<void>,
  minimizeReader: () => ipcRenderer.invoke('reader:minimize') as Promise<void>,
  quitApp: () => ipcRenderer.invoke('reader:quit') as Promise<void>,
  openLanguageSettings: () => ipcRenderer.invoke('shell:language-settings') as Promise<void>,
  onCaptureProcessing: (callback: (payload: { info: CaptureInfo; imageDataUrl?: string }) => void) =>
    subscribe('capture:processing', callback),
  onCaptureResult: (callback: (payload: CaptureResultPayload) => void) =>
    subscribe('capture:result', callback),
  onCaptureCancelled: (callback: () => void) => subscribe('capture:cancelled', callback),
  onSettingsChanged: (callback: (settings: PublicSettings) => void) =>
    subscribe('settings:changed', callback),
  onHotkeyPressed: (callback: () => void) => subscribe('hotkey:pressed', callback),
  onMenuAction: (callback: (action: string) => void) => subscribe('menu:action', callback),
};

contextBridge.exposeInMainWorld('miyo', bridge);
