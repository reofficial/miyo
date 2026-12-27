import { build } from 'esbuild';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

const common = {
  bundle: true,
  platform: 'node',
  format: 'cjs',
  target: 'node22',
  sourcemap: true,
  logLevel: 'info',
  external: ['electron', 'kuromoji', 'electron-updater', 'sherpa-onnx-node'],
};

await build({
  ...common,
  entryPoints: [path.join(root, 'electron/main.ts')],
  outfile: path.join(root, 'dist/main/main.cjs'),
});

await build({
  ...common,
  entryPoints: [path.join(root, 'electron/ocr-worker.ts')],
  outfile: path.join(root, 'dist/main/ocr-worker.cjs'),
});

await build({
  ...common,
  entryPoints: [path.join(root, 'electron/preload-reader.ts')],
  outfile: path.join(root, 'dist/preload/reader.cjs'),
});

await build({
  ...common,
  entryPoints: [path.join(root, 'electron/preload-overlay.ts')],
  outfile: path.join(root, 'dist/preload/overlay.cjs'),
});

console.log('Electron main + preload built.');
