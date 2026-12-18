import { spawn } from 'node:child_process';

const child = spawn(process.execPath, ['scripts/dev.mjs'], {
  stdio: 'inherit',
  env: { ...process.env, PORT: '8000' },
});

for (const signal of ['SIGINT', 'SIGTERM'])
  process.once(signal, () => {
    if (child.exitCode === null) child.kill(signal);
  });

child.on('error', (error) => {
  console.error(error);
  process.exitCode = 1;
});
child.on('exit', (code, signal) => {
  process.exitCode = code ?? (signal ? 1 : 0);
});
