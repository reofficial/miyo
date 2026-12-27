/**
 * OCR utility process.
 *
 * Runs PP-OCRv6 through onnxruntime-node in a separate Electron utility process.
 * This keeps its ONNX Runtime 1.31 DLL isolated from the ORT 1.28 DLL that
 * sherpa-onnx-node loads in the main process for local voice, so both features
 * can be used in any order.
 */
import path from 'node:path';

interface ParentPort {
  on(event: 'message', listener: (event: { data: unknown }) => void): void;
  postMessage(message: unknown): void;
}

const port = (process as unknown as { parentPort?: ParentPort }).parentPort;
if (!port) throw new Error('OCR worker must run inside Electron utilityProcess.');

interface OcrRequest {
  type: 'ocr';
  id: number;
  rgb: Uint8Array;
  width: number;
  height: number;
}

interface OcrLineResult {
  text: string;
  confidence: number;
  vertical: boolean;
  bbox: [number, number, number, number];
}

const modelDir = process.env.MIYO_OCR_DIR || path.join(__dirname, '..', 'resources', 'ocr');
// eslint-disable-next-line @typescript-eslint/no-var-requires
const { PPOCR } = require('./ocr-pipeline.cjs') as {
  PPOCR: {
    create(options: Record<string, unknown>): Promise<{
      run(rgb: Uint8Array, width: number, height: number): Promise<{
        lines: OcrLineResult[];
        timings: Record<string, number>;
      }>;
      close(): Promise<void>;
      loadTimings?: Record<string, unknown>;
    }>;
  };
};

let modelPromise: ReturnType<typeof PPOCR.create> | null = null;
let queue: Promise<void> = Promise.resolve();

function getModel() {
  if (!modelPromise) {
    modelPromise = PPOCR.create({
      variant: 'v6',
      threads: 4,
      recBatchSize: 6,
      det: path.join(modelDir, 'PP-OCRv6_det_small.onnx'),
      rec: path.join(modelDir, 'PP-OCRv6_rec_small.onnx'),
      dict: path.join(modelDir, 'ppocrv6_dict.txt'),
    }).catch((err) => {
      modelPromise = null;
      throw err;
    });
  }
  return modelPromise;
}

port.on('message', (event) => {
  const msg = event.data as OcrRequest | { type: 'shutdown' } | null;
  if (!msg || typeof msg !== 'object') return;
  if (msg.type === 'shutdown') {
    void queue.finally(() => process.exit(0));
    return;
  }
  if (msg.type !== 'ocr') return;
  const req = msg;
  queue = queue.then(async () => {
    try {
      const model = await getModel();
      const rgb = req.rgb instanceof Uint8Array ? req.rgb : Uint8Array.from(req.rgb as number[]);
      const res = await model.run(rgb, req.width, req.height);
      port.postMessage({
        type: 'result',
        id: req.id,
        ok: true,
        lines: res.lines,
        timings: res.timings,
        pid: process.pid,
      });
    } catch (err) {
      port.postMessage({
        type: 'result',
        id: req.id,
        ok: false,
        error: err instanceof Error ? err.message : String(err),
        pid: process.pid,
      });
    }
  });
});

// Load the models as soon as the process starts so the first capture is quick.
getModel()
  .then((model) => {
    port.postMessage({ type: 'ready', pid: process.pid, loadTimings: model.loadTimings || null });
  })
  .catch((err) => {
    port.postMessage({
      type: 'fatal',
      error: err instanceof Error ? err.message : String(err),
      pid: process.pid,
    });
  });
