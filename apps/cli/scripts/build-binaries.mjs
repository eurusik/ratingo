import { execFileSync } from 'node:child_process';
import { mkdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const BUN_VERSION = '1.4.5';
const BYTES_PER_MB = 1024 * 1024;

const TARGETS = [
  { bun: 'bun-darwin-arm64', file: 'ratingo-darwin-arm64' },
  { bun: 'bun-darwin-x64', file: 'ratingo-darwin-x64' },
  { bun: 'bun-linux-arm64', file: 'ratingo-linux-arm64' },
  { bun: 'bun-linux-x64-baseline', file: 'ratingo-linux-x64' },
  { bun: 'bun-linux-arm64-musl', file: 'ratingo-linux-arm64-musl' },
  { bun: 'bun-linux-x64-baseline-musl', file: 'ratingo-linux-x64-musl' },
  { bun: 'bun-windows-x64', file: 'ratingo-windows-x64.exe' },
];

const appDir = dirname(dirname(fileURLToPath(import.meta.url)));
const outDir = join(appDir, 'dist', 'bin');
const wanted = process.argv.slice(2);
const targets = wanted.length === 0 ? TARGETS : TARGETS.filter(({ file }) => wanted.includes(file));

if (targets.length === 0) {
  process.stderr.write(`Unknown target. Known: ${TARGETS.map(({ file }) => file).join(', ')}\n`);
  process.exit(1);
}

const version = (process.env.RATINGO_CLI_VERSION ?? '').trim().replace(/^v/, '');

const definitionsFor = (file) =>
  version === ''
    ? []
    : [
        '--define',
        `RATINGO_CLI_VERSION=${JSON.stringify(version)}`,
        '--define',
        `RATINGO_CLI_ASSET=${JSON.stringify(file)}`,
      ];

rmSync(outDir, { recursive: true, force: true });
mkdirSync(outDir, { recursive: true });

for (const { bun, file } of targets) {
  const outfile = join(outDir, file);
  execFileSync(
    'npx',
    [
      '--yes',
      `bun@${BUN_VERSION}`,
      'build',
      '--compile',
      '--minify',
      ...definitionsFor(file),
      `--target=${bun}`,
      join(appDir, 'src', 'main.ts'),
      '--outfile',
      outfile,
    ],
    { cwd: appDir, stdio: ['ignore', 'ignore', 'inherit'] },
  );
  const megabytes = Math.round(statSync(outfile).size / BYTES_PER_MB);
  process.stdout.write(`${file}  ${megabytes} MB\n`);
}

if (version !== '') writeFileSync(join(outDir, 'cli-version.txt'), `${version}\n`);
