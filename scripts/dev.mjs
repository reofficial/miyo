import { createServer } from 'vite';
import { spawn, execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const electronPath = require('electron');

const server = await createServer({
  root,
  server: { port: 5173, strictPort: true },
});
await server.listen();
const address = server.httpServer?.address();
const port = typeof address === 'object' && address ? address.port : 5173;
const devUrl = `http://localhost:${port}`;
console.log(`\nMiyo renderer dev server: ${devUrl}`);

// Build the Electron main + preload bundles once. Restart this script after
// changing files under electron/ (renderer changes hot-reload instantly).
execFileSync(process.execPath, [path.join(root, 'scripts', 'build-electron.mjs')], {
  cwd: root,
  stdio: 'inherit',
});

const env = { ...process.env, MIYO_DEV_URL: devUrl };
delete env.ELECTRON_RUN_AS_NODE;

const child = spawn(electronPath, ['.'], { cwd: root, env, stdio: 'inherit' });
child.on('error', async (error) => {
  console.error('Could not launch Electron:', error);
  await server.close();
  process.exit(1);
});
child.on('close', async (code) => {
  await server.close();
  process.exit(code ?? 0);
});
