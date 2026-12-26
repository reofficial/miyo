import type { TtsModelInfo } from '../shared/types';

export interface TtsCatalogFile {
  /** Filename inside the installed model directory. */
  name: string;
  url: string;
  size: number;
  sha256: string;
}

export interface TtsCatalogModel extends TtsModelInfo {
  engine: 'supertonic' | 'vits';
  files: TtsCatalogFile[];
  engineConfig: Record<string, string>;
  generation: { numSteps?: number; lang?: string };
}

const SUPER_REVISION = '3cadd1ee6394adea1bd021217a0e650ede09a323';
const SUPER_EXPORT_REVISION = 'cca5a0e6c96e1d2c720986bf7e75fcc81dee3ae4';
const SUPER_SOURCE = 'https://huggingface.co/Supertone/supertonic-3';
const SUPER_MIRROR = `https://huggingface.co/csukuangfj2/sherpa-onnx-supertonic-3-tts-int8-2026-05-11/resolve/${SUPER_EXPORT_REVISION}`;
const SUPER_LICENSE = `https://huggingface.co/Supertone/supertonic-3/resolve/${SUPER_REVISION}/LICENSE`;
const SUPER_ATTRIBUTION =
  'Supertonic 3 © 2026 Suptone Inc. Model weights licensed under the BigScience Open RAIL-M License; ONNX int8 export by the sherpa-onnx project. Not affiliated with or endorsed by Suptone.';

const SUPER_VOICES = ['F1', 'F2', 'F3', 'F4', 'F5', 'M1', 'M2', 'M3', 'M4', 'M5'];

const SUPER_FILES: TtsCatalogFile[] = [
  {
    name: 'duration_predictor.int8.onnx',
    url: `${SUPER_MIRROR}/duration_predictor.int8.onnx`,
    size: 3700147,
    sha256: 'c3eb91414d5ff8a7a239b7fe9e34e7e2bf8a8140d8375ffb14718b1c639325db',
  },
  {
    name: 'text_encoder.int8.onnx',
    url: `${SUPER_MIRROR}/text_encoder.int8.onnx`,
    size: 36416150,
    sha256: 'c7befd5ea8c3119769e8a6c1486c4edc6a3bc8365c67621c881bbb774b9902ff',
  },
  {
    name: 'vector_estimator.int8.onnx',
    url: `${SUPER_MIRROR}/vector_estimator.int8.onnx`,
    size: 78400833,
    sha256: '20cd86fa5c6effedfda0e7cffe5b0569ca401c440a0c3a1d72bf39286c0db3fd',
  },
  {
    name: 'vocoder.int8.onnx',
    url: `${SUPER_MIRROR}/vocoder.int8.onnx`,
    size: 25991073,
    sha256: 'e923d60f53f95eb1ce235f1dc33ec56d9c057823c96fa6f8acf98f32b0da6152',
  },
  {
    name: 'tts.json',
    url: `${SUPER_MIRROR}/tts.json`,
    size: 8253,
    sha256: '42078d3aef1cd43ab43021f3c54f47d2d75ceb4e75f627f118890128b06a0d09',
  },
  {
    name: 'unicode_indexer.bin',
    url: `${SUPER_MIRROR}/unicode_indexer.bin`,
    size: 262144,
    sha256: '8402ca48e5189a8950138580b0fff64db6f072f24ac07cd54ba8b2fbb9883b30',
  },
  {
    name: 'voice.bin',
    url: `${SUPER_MIRROR}/voice.bin`,
    size: 517168,
    sha256: '67d5209b0ee8ce6c74105ffbe12fe6a7628aea3b4ba2fcb308a4a67938a93ce8',
  },
  {
    name: 'LICENSE-openrail.txt',
    url: SUPER_LICENSE,
    size: 15007,
    sha256: '0d944a9110fed9a9602d60e0423a272903e7bd21ab060490774efc77c2275e9f',
  },
];

export const TTS_CATALOG: TtsCatalogModel[] = [
  {
    id: 'supertonic-3-ja',
    name: 'Supertonic 3 — Compact',
    author: 'Supertone',
    description:
      'A modern, lightweight Japanese voice with ten styles. Fast on CPU, clear punctuation handling and a natural conversational tone. Int8 build for Miyo’s offline engine.',
    sourceUrl: SUPER_SOURCE,
    license: 'OpenRAIL-M',
    licenseUrl: `https://huggingface.co/Supertone/supertonic-3/blob/${SUPER_REVISION}/LICENSE`,
    attribution: SUPER_ATTRIBUTION,
    sizeBytes: SUPER_FILES.reduce((sum, file) => sum + file.size, 0),
    speakers: SUPER_VOICES,
    tags: ['Fast CPU'],
    recommended: true,
    engine: 'supertonic',
    files: SUPER_FILES,
    engineConfig: {
      durationPredictor: 'duration_predictor.int8.onnx',
      textEncoder: 'text_encoder.int8.onnx',
      vectorEstimator: 'vector_estimator.int8.onnx',
      vocoder: 'vocoder.int8.onnx',
      ttsJson: 'tts.json',
      unicodeIndexer: 'unicode_indexer.bin',
      voiceStyle: 'voice.bin',
    },
    generation: { numSteps: 8, lang: 'ja' },
  },
];

export function getTtsCatalogModel(id: string): TtsCatalogModel | undefined {
  return TTS_CATALOG.find((model) => model.id === id);
}
