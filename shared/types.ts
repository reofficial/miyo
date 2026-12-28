/* Shared contracts between the Electron main process, preload bridges and React renderer. */

import type { ProviderId } from './ai-providers';

export type PosCategory =
  | 'noun'
  | 'verb'
  | 'adjective'
  | 'adverb'
  | 'particle'
  | 'auxiliary'
  | 'determiner'
  | 'conjunction'
  | 'interjection'
  | 'prefix'
  | 'suffix'
  | 'symbol'
  | 'whitespace'
  | 'other';

export interface Token {
  i: number;
  surface: string;
  /** Dictionary / lemma form. */
  base: string;
  /** Hiragana reading of the surface form. */
  reading: string;
  /** Hiragana reading of the dictionary form. */
  baseReading: string;
  pronunciation: string;
  pos: string;
  posDetail1: string;
  posDetail2: string;
  posDetail3: string;
  conjugatedType: string;
  conjugatedForm: string;
  category: PosCategory;
  /** Human friendly part-of-speech label, e.g. "Godan verb". */
  posLabel: string;
  wordType: string;
  interactive: boolean;
  romaji: string;
  baseRomaji: string;
}

export interface Sentence {
  id: string;
  index: number;
  paragraphIndex: number;
  text: string;
  tokens: Token[];
}

export interface Paragraph {
  index: number;
  sentenceIndexes: number[];
}

export interface TokenizedText {
  text: string;
  paragraphs: Paragraph[];
  sentences: Sentence[];
  sentenceCount: number;
  tokenCount: number;
  charCount: number;
}

export interface OcrStatus {
  available: boolean;
  japaneseAvailable: boolean;
  languages: string[];
  error?: string;
  /** Preferred engine for the next capture: bundled local model or Windows fallback. */
  engine?: 'local' | 'windows';
  localEngineAvailable?: boolean;
  localEngineVersion?: string;
  localEngineError?: string;
  windowsOcrAvailable?: boolean;
  windowsJapaneseAvailable?: boolean;
}

export interface OcrWord {
  text: string;
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface OcrLine {
  text: string;
  x: number;
  y: number;
  width: number;
  height: number;
  words: OcrWord[];
}

export interface OcrRawResult {
  text: string;
  width: number;
  height: number;
  language: string;
  lines: OcrLine[];
  engine?: 'local' | 'windows';
  confidence?: number;
  durationMs?: number;
}

export interface CaptureInfo {
  source: 'screen' | 'manual';
  displayId?: number;
  selection?: { x: number; y: number; width: number; height: number };
  capturedAt: number;
  imageDataUrl?: string;
  ocrText?: string;
  ocrLineCount?: number;
  ocrEngine?: 'local' | 'windows';
  durationMs?: number;
}

export interface CaptureResultPayload {
  ok: boolean;
  info?: CaptureInfo;
  text?: string;
  error?: string;
  code?: string;
}

/* ------------------------------- Jisho ---------------------------------- */

export interface JishoSense {
  english: string[];
  partsOfSpeech: string[];
  tags: string[];
  info?: string;
}

export interface JishoResult {
  query: string;
  matched: boolean;
  word: string;
  reading: string;
  isCommon: boolean;
  jlpt: string[];
  tags: string[];
  senses: JishoSense[];
  jishoUrl: string;
  fetchedAt: number;
  error?: string;
}

export interface JishoLookupResponse {
  ok: boolean;
  result?: JishoResult;
  error?: string;
}

/* ------------------------------ AI (Sensei) ------------------------------ */

export interface Highlight {
  type: 'slang' | 'idiom' | 'grammar' | 'culture' | 'nuance' | 'keigo' | string;
  text: string;
  note: string;
  sentenceIndex: number | null;
}

export interface OverviewSentence {
  index: number;
  translation: string;
}

export interface PassageOverview {
  translation: string;
  tone: string;
  difficulty: string;
  summary: string;
  sentences: OverviewSentence[];
  highlights: Highlight[];
}

export interface SentenceTokenNote {
  i: number;
  gloss: string;
  note?: string;
  /** Optional corrections for slang, names, or mis-segmented words. */
  lemma?: string;
  reading?: string;
  pos?: string;
}

export interface SentenceDetail {
  sentenceIndex: number;
  translation: string;
  literal?: string;
  tone?: string;
  notes: string[];
  tokens: SentenceTokenNote[];
}

export type AiErrorCode =
  | 'NO_KEY'
  | 'AUTH'
  | 'RATE_LIMIT'
  | 'NETWORK'
  | 'SERVER'
  | 'BAD_RESPONSE'
  | 'TIMEOUT'
  | 'ABORTED'
  | 'CONFIG';

export interface AiResult<T> {
  ok: boolean;
  data?: T;
  error?: string;
  code?: AiErrorCode;
}

/* ------------------------------- Kanji ---------------------------------- */

export interface KanjiExample {
  word: string;
  reading: string;
  meaning: string;
  /** True for common/priority JMdict words (indicated by the source data). */
  common?: boolean;
}

export interface KanjiInfo {
  character: string;
  strokes: number;
  grade: number | null;
  jlpt: number | null;
  radical: string | null;
  on: string[];
  kun: string[];
  meanings: string[];
  components: string[];
  examples: KanjiExample[];
}

export interface KanjiStrokeData {
  character: string;
  viewBox: string;
  paths: string[];
}

export interface KanjiDetail {
  character: string;
  info: KanjiInfo | null;
  strokes: KanjiStrokeData | null;
}

/* --------------------------- Study / recall ------------------------------ */

export type RecallMnemonicStyle = 'parts' | 'sound' | 'scene';

export interface RecallMnemonic {
  style: RecallMnemonicStyle;
  text: string;
}

export interface RecallKanjiHook {
  character: string;
  mnemonics: RecallMnemonic[];
  /** @deprecated kept while UI migrates */
  hook?: string;
}

export interface RecallExample {
  ja: string;
  en: string;
}

/** A recall entry is either for a whole word or for one kanji on its detail sheet. */
export type RecallMode = 'word' | 'kanji';

export interface WordRecall {
  usage?: string;
  mnemonics: RecallMnemonic[];
  examples: RecallExample[];
  kanji: RecallKanjiHook[];
  /** @deprecated kept while UI migrates */
  wordHook?: string;
  /** @deprecated kept while UI migrates */
  soundHook?: string;
  /** @deprecated kept while UI migrates */
  remember?: string;
}

export interface RecallRequest {
  word: string;
  surface?: string;
  reading: string;
  romaji?: string;
  posLabel?: string;
  meanings: string[];
  /** Omit (or 'word') for word cards; 'kanji' builds a hook for one kanji. */
  mode?: RecallMode;
  /** @deprecated no longer sent or used; kept for current renderer compile */
  context?: string;
  /** @deprecated no longer sent or used; kept for current renderer compile */
  contextTranslation?: string;
}

/* --------------------------------- Audio ---------------------------------- */

export interface TtsModelInfo {
  id: string;
  name: string;
  author: string;
  description: string;
  sourceUrl: string;
  license: string;
  licenseUrl?: string;
  sizeBytes: number;
  speakers: string[];
  tags: string[];
  recommended?: boolean;
  attribution?: string;
}

export type TtsModelStatus = 'available' | 'installing' | 'installed' | 'error';

export interface TtsModelView extends TtsModelInfo {
  status: TtsModelStatus;
  installed: boolean;
  active: boolean;
  progress?: number;
  installedBytes?: number;
  error?: string;
}

export interface TtsState {
  supported: boolean;
  engineError?: string;
  models: TtsModelView[];
  activeModelId: string | null;
  speaker: number;
  speed: number;
  installingId?: string | null;
}

export interface SpeakResult {
  ok: boolean;
  audioBase64?: string;
  mime?: string;
  durationMs?: number;
  cached?: boolean;
  error?: string;
  code?: 'NO_VOICE' | 'NOT_INSTALLED' | 'ENGINE' | 'TEXT' | 'BUSY';
}

/* ------------------------------ Settings -------------------------------- */

export interface PublicSettings {
  hasApiKey: boolean;
  apiKeySource: 'stored' | 'env' | null;
  apiKeyHint: string;
  provider: ProviderId;
  baseUrl: string;
  model: string;
  hotkey: string;
  hotkeyRequested: string;
  hotkeyFallback: boolean;
  ocrLanguage: string;
  alwaysOnTop: boolean;
  launchAtLogin: boolean;
  startInTray: boolean;
  ttsModel: string;
  ttsSpeaker: number;
  ttsSpeed: number;
  aiConfigured: boolean;
}

export interface SettingsPatch {
  provider?: ProviderId;
  baseUrl?: string;
  model?: string;
  hotkey?: string;
  alwaysOnTop?: boolean;
  launchAtLogin?: boolean;
  startInTray?: boolean;
  ttsModel?: string;
  ttsSpeaker?: number;
  ttsSpeed?: number;
}

export interface BootstrapInfo {
  settings: PublicSettings;
  ocr: OcrStatus;
  version: string;
  platform: string;
  isPackaged: boolean;
  paths: { userData: string };
}

export interface AiTestResult {
  ok: boolean;
  message: string;
  model?: string;
  latencyMs?: number;
}

/* ------------------------------- Updates --------------------------------- */

export type UpdateStatus =
  | 'idle'
  | 'disabled'
  | 'checking'
  | 'available'
  | 'not-available'
  | 'downloading'
  | 'downloaded'
  | 'error';

export interface UpdateState {
  status: UpdateStatus;
  currentVersion: string;
  latestVersion?: string;
  progress?: number;
  message?: string;
  canCheck: boolean;
}

/* --------------------------- Renderer bridge ---------------------------- */

export interface ReaderBridge {
  getBootstrap(): Promise<BootstrapInfo>;
  updateSettings(patch: SettingsPatch): Promise<PublicSettings>;
  setApiKey(key: string): Promise<PublicSettings>;
  clearApiKey(): Promise<PublicSettings>;
  testAi(): Promise<AiTestResult>;
  getUpdateState(): Promise<UpdateState>;
  checkForUpdates(): Promise<UpdateState>;
  installUpdate(): Promise<void>;
  onUpdateState(callback: (state: UpdateState) => void): () => void;
  setHotkeyRecording(active: boolean): Promise<void>;
  tokenize(text: string): Promise<TokenizedText>;
  lookupJisho(term: string): Promise<JishoLookupResponse>;
  prefetchJisho(terms: string[]): void;
  onJishoResult(callback: (payload: { query: string; result: JishoResult | null }) => void): () => void;
  getKanji(character: string): Promise<KanjiDetail | null>;
  aiRecall(payload: RecallRequest, refresh?: boolean): Promise<AiResult<WordRecall>>;
  getTtsState(): Promise<TtsState>;
  installTtsModel(id: string): Promise<TtsState>;
  cancelTtsInstall(id: string): Promise<TtsState>;
  removeTtsModel(id: string): Promise<TtsState>;
  selectTtsModel(id: string): Promise<TtsState>;
  onTtsState(callback: (state: TtsState) => void): () => void;
  speak(payload: { text: string; kind?: 'word' | 'sentence' | 'test' }): Promise<SpeakResult>;
  aiOverview(payload: { text: string; sentences: string[]; refresh?: boolean }): Promise<AiResult<PassageOverview>>;
  aiSentence(payload: {
    passage: string;
    sentenceIndex: number;
    sentence: string;
    contextBefore: string;
    contextAfter: string;
    tokens: Array<{ i: number; surface: string; base: string; reading: string; pos: string; posLabel: string }>;
  }): Promise<AiResult<SentenceDetail>>;
  startCapture(): Promise<void>;
  openExternal(url: string): Promise<void>;
  copyText(text: string): Promise<void>;
  showReader(): Promise<void>;
  hideReader(): Promise<void>;
  minimizeReader(): Promise<void>;
  quitApp(): Promise<void>;
  openLanguageSettings(): Promise<void>;
  onCaptureProcessing(callback: (payload: { info: CaptureInfo; imageDataUrl?: string }) => void): () => void;
  onCaptureResult(callback: (payload: CaptureResultPayload) => void): () => void;
  onCaptureCancelled(callback: () => void): () => void;
  onSettingsChanged(callback: (settings: PublicSettings) => void): () => void;
  onHotkeyPressed(callback: () => void): () => void;
  onMenuAction(callback: (action: string) => void): () => void;
}

export interface OverlayBridge {
  getDisplayInfo(): Promise<{ id: number; bounds: { x: number; y: number; width: number; height: number }; isCursorDisplay: boolean }>;
  complete(selection: { x: number; y: number; width: number; height: number }): void;
  cancel(): void;
}

declare global {
  interface Window {
    miyo: ReaderBridge;
    miyoOverlay: OverlayBridge;
  }
}
