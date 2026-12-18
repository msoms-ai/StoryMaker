import { spawnSync } from 'child_process';
import fs from 'fs';
import path from 'path';

const viteBin = path.join(process.cwd(), 'node_modules', 'vite', 'bin', 'vite.js');
const result = spawnSync(process.execPath, [viteBin, 'build'], {
  encoding: 'utf8',
  stdio: ['inherit', 'pipe', 'pipe']
});

if (result.stdout) process.stdout.write(result.stdout);
if (result.stderr) process.stderr.write(result.stderr);

if (result.status === 0) {
  process.exit(0);
}

const combinedOutput = `${result.stdout || ''}\n${result.stderr || ''}`;
const isGlibcNativeError =
  combinedOutput.includes('GLIBC_') ||
  combinedOutput.includes('ERR_DLOPEN_FAILED') ||
  combinedOutput.includes('@rollup/rollup-linux-x64-gnu');

const prebuiltIndex = path.join(process.cwd(), 'dist', 'index.html');
if (isGlibcNativeError && fs.existsSync(prebuiltIndex)) {
  console.warn(
    '[Build] Native Rollup binary is incompatible with this server GLIBC version; using pre-built dist/ committed in repository.'
  );
  process.exit(0);
}

process.exit(result.status || 1);
