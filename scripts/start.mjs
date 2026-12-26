import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const env = { ...process.env };
// Some hosts (including Electron-based terminals) export this and would make
// Electron start in plain Node mode, where require('electron') is only a path.
delete env.ELECTRON_RUN_AS_NODE;
delete env.YOMU_DEV_URL;

const child = spawn(require('electron'), ['.'], { cwd: root, env, stdio: 'inherit' });
child.on('close', (code) => process.exit(code ?? 0));
