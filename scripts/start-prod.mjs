import { spawn } from 'node:child_process';
import path from 'node:path';

const [major, minor] = process.versions.node.split('.').map(Number);
// Node added --use-system-ca in 22.15.0 / 23.9.0 / 24.x — enable automatically when supported
// so local Windows/enterprise root CAs work while older cloud Node runtimes never fail on unknown flag.
const supportsSystemCa =
  major >= 24 || (major === 23 && minor >= 9) || (major === 22 && minor >= 15);

const entry = path.resolve(process.cwd(), 'dist-server', 'server.mjs');
const args = supportsSystemCa ? ['--use-system-ca', entry] : [entry];

const child = spawn(process.execPath, args, {
  stdio: 'inherit',
  env: {
    NODE_ENV: 'production',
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
