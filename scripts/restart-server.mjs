import { execSync, spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const port = Number(process.env.PORT || 3000);
const scriptDir = path.dirname(fileURLToPath(import.meta.url));
const cwd = path.resolve(scriptDir, '..');
const shouldBuild = process.argv.includes('--build');

function stopExistingListener(targetPort) {
  try {
    if (process.platform === 'win32') {
      const out = execSync(
        `powershell -NoProfile -Command "Get-NetTCPConnection -LocalPort ${targetPort} -State Listen -ErrorAction SilentlyContinue | Select-Object -ExpandProperty OwningProcess -Unique"`,
        { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] },
      ).trim();
      const pids = out
        .split(/\r?\n/)
        .map((s) => Number(s.trim()))
        .filter((pid) => Number.isInteger(pid) && pid > 0 && pid !== process.pid);
      for (const pid of pids) {
        try {
          process.kill(pid, 'SIGTERM');
          console.log(`[restart-server] Stopped previous process PID ${pid} on port ${targetPort}.`);
        } catch {
          try {
            execSync(`taskkill /PID ${pid} /F`, { stdio: 'ignore' });
            console.log(`[restart-server] Force-stopped previous process PID ${pid} on port ${targetPort}.`);
          } catch {
            // already exited
          }
        }
      }
    } else {
      const out = execSync(`lsof -ti tcp:${targetPort} -sTCP:LISTEN || true`, {
        encoding: 'utf8',
        stdio: ['ignore', 'pipe', 'ignore'],
      }).trim();
      const pids = out
        .split(/\r?\n/)
        .map((s) => Number(s.trim()))
        .filter((pid) => Number.isInteger(pid) && pid > 0 && pid !== process.pid);
      for (const pid of pids) {
        try {
          process.kill(pid, 'SIGTERM');
          console.log(`[restart-server] Stopped previous process PID ${pid} on port ${targetPort}.`);
        } catch {
          // already exited
        }
      }
    }
  } catch {
    // No existing listener or unable to query
  }
}

if (shouldBuild || !fs.existsSync(path.resolve(cwd, 'dist-server', 'server.mjs'))) {
  console.log('[restart-server] Building production client and server bundles...');
  execSync('npm run build', { cwd, stdio: 'inherit' });
}

stopExistingListener(port);

// Brief settle pause so OS releases the TCP socket cleanly before rebinding
await new Promise((resolve) => setTimeout(resolve, 600));

const startScript = path.resolve(cwd, 'scripts', 'start-prod.mjs');
console.log(`[restart-server] Starting StratView production server on http://localhost:${port}...`);
const child = spawn(process.execPath, [startScript], {
  cwd,
  stdio: 'inherit',
  env: {
    NODE_ENV: 'production',
    PORT: String(port),
    ...process.env,
  },
});

for (const sig of ['SIGINT', 'SIGTERM']) {
  process.on(sig, () => {
    if (!child.killed) child.kill(sig);
  });
}

child.on('exit', (code, signal) => {
  if (signal) {
    process.kill(process.pid, signal);
    return;
  }
  process.exit(code ?? 0);
});
