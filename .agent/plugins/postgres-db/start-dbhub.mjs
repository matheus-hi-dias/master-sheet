import { readFileSync } from 'node:fs';
import { spawn } from 'node:child_process';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const repoRoot = resolve(__dirname, '../../..');
const envPath = resolve(repoRoot, 'apps/api/.env');

let envContent;
try {
  envContent = readFileSync(envPath, 'utf8');
} catch {
  console.error(`[postgres-db] Could not read ${envPath}`);
  process.exit(1);
}

const match = envContent.match(/^DATABASE_URL=["']?([^"'\r\n]+)["']?/m);
if (!match) {
  console.error('[postgres-db] DATABASE_URL not found in apps/api/.env');
  process.exit(1);
}

const child = spawn(
  process.platform === 'win32' ? 'pnpm.cmd' : 'pnpm',
  ['dlx', '@bytebase/dbhub'],
  {
    stdio: 'inherit',
    shell: process.platform === 'win32',
    env: {
      ...process.env,
      DSN: match[1],
    },
  },
);

child.on('exit', (code) => process.exit(code ?? 0));
