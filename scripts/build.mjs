import { spawnSync, execSync } from 'child_process';
import fs from 'fs';
import path from 'path';

function stampBuildInfo() {
  try {
    const distDir = path.join(process.cwd(), 'dist');
    if (!fs.existsSync(distDir)) return;
    let commit = 'unknown';
    try {
      commit = execSync('git rev-parse --short HEAD', { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
    } catch {
      const gitBin = 'C:\\Program Files\\Git\\cmd\\git.exe';
      if (fs.existsSync(gitBin)) {
        try {
          commit = execSync(`"${gitBin}" rev-parse --short HEAD`, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
        } catch {}
      }
    }
    const pkg = JSON.parse(fs.readFileSync(path.join(process.cwd(), 'package.json'), 'utf8'));
    fs.writeFileSync(
      path.join(distDir, 'build-info.json'),
      JSON.stringify({ version: pkg.version || '1.4.0', commit, buildTime: new Date().toISOString() }, null, 2),
      'utf8'
    );
  } catch (e) {
    console.warn('[Build] Could not stamp build-info.json:', e.message);
  }
}

const viteBin = path.join(process.cwd(), 'node_modules', 'vite', 'bin', 'vite.js');
const result = spawnSync(process.execPath, [viteBin, 'build'], {
  encoding: 'utf8',
  stdio: ['inherit', 'pipe', 'pipe']
});

if (result.stdout) process.stdout.write(result.stdout);
if (result.stderr) process.stderr.write(result.stderr);

if (result.status === 0) {
  stampBuildInfo();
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
