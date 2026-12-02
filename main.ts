// Ember Coast Rush — Node 22 entrypoint (standard library only).
// Copies game/ and screenshots/ into the output directory, then builds
// dossier.json with the make.fun vendor library. Deterministic: two runs
// produce a byte-identical dossier.
import { copyFileSync, existsSync, lstatSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { basename, dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DossierError } from './vendor/makefun-game.ts';

const CAPS = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};
const INDEX_HTML_MAX_BYTES = 1024 * 1024;
const PNG_MAGIC = [0x89, 0x50, 0x4e, 0x47];
const JPEG_MAGIC = [0xff, 0xd8, 0xff];

const root = dirname(fileURLToPath(import.meta.url));
const outDir = resolve(process.env.MAKEFUN_OUTPUT_DIR || join(root, 'out'));

const problems: string[] = [];
function reject(path: string, detail: string, limit: string) {
  problems.push(`REJECTED: ${path}: ${detail} (limit: ${limit})`);
}

function listTree(dir: string, base: string, acc: string[]): string[] {
  const entries = readdirSync(dir).sort();
  for (const name of entries) {
    const full = join(dir, name);
    const rel = relative(base, full).split(/[\\/]/).join('/');
    const st = lstatSync(full);
    if (st.isSymbolicLink()) {
      reject(rel, 'symlink found', 'no symlinks or special files in game/');
      continue;
    }
    if (!st.isFile() && !st.isDirectory()) {
      reject(rel, 'special file found', 'no symlinks or special files in game/');
      continue;
    }
    acc.push(rel);
    if (st.isDirectory()) listTree(full, base, acc);
  }
  return acc;
}

function copyTree(src: string, dst: string) {
  mkdirSync(dst, { recursive: true });
  for (const name of readdirSync(src).sort()) {
    const from = join(src, name);
    const to = join(dst, name);
    const st = lstatSync(from);
    if (st.isDirectory()) copyTree(from, to);
    else copyFileSync(from, to);
  }
}

function validateGame(gameDir: string) {
  if (!existsSync(gameDir)) {
    reject('game/', 'folder game/ is missing', 'game/ must exist');
    return;
  }
  const indexPath = join(gameDir, 'index.html');
  if (!existsSync(indexPath)) {
    reject('game/index.html', 'index.html is missing', 'game/ must contain index.html');
  } else {
    const size = statSync(indexPath).size;
    if (size > INDEX_HTML_MAX_BYTES) {
      reject('game/index.html', `size ${size} bytes`, `index.html max ${INDEX_HTML_MAX_BYTES} bytes`);
    }
  }
  const entries = listTree(gameDir, gameDir, []);
  const files = entries.filter((rel) => statSync(join(gameDir, rel)).isFile());
  if (files.length > CAPS.game_max_files) {
    reject('game/', `${files.length} files`, `game max ${CAPS.game_max_files} files`);
  }
  let total = 0;
  for (const rel of files) {
    total += statSync(join(gameDir, rel)).size;
    const pathBytes = Buffer.byteLength(rel, 'utf8');
    if (pathBytes > CAPS.game_path_max_bytes) {
      reject(`game/${rel}`, `path is ${pathBytes} bytes`, `game path max ${CAPS.game_path_max_bytes} bytes`);
    }
  }
  if (total > CAPS.game_max_bytes) {
    reject('game/', `total ${total} bytes`, `game max ${CAPS.game_max_bytes} bytes`);
  }
}

function validateScreenshots(shotsDir: string) {
  if (!existsSync(shotsDir)) {
    reject('screenshots/', 'folder screenshots/ is missing', 'screenshots/ must exist');
    return;
  }
  const names = readdirSync(shotsDir).sort();
  const files = names.filter((n) => statSync(join(shotsDir, n)).isFile());
  if (files.length === 0) {
    reject('screenshots/', 'no screenshot files', 'screenshots/ must contain images');
  }
  if (files.length > CAPS.screenshots.max) {
    reject('screenshots/', `${files.length} files`, `screenshots max ${CAPS.screenshots.max}`);
  }
  for (const name of files) {
    const rel = `screenshots/${name}`;
    if (!/^[A-Za-z0-9][A-Za-z0-9._-]*\.(jpg|jpeg|png)$/i.test(name)) {
      reject(rel, `invalid file name "${name}"`, 'screenshot names must be plain file names ending .jpg/.jpeg/.png');
    }
    const full = join(shotsDir, name);
    const size = statSync(full).size;
    if (size > CAPS.screenshots.max_bytes) {
      reject(rel, `size ${size} bytes`, `screenshot max ${CAPS.screenshots.max_bytes} bytes each`);
    }
    const head = readFileSync(full).subarray(0, 4);
    const isPng = PNG_MAGIC.every((b, i) => head[i] === b);
    const isJpeg = JPEG_MAGIC.every((b, i) => head[i] === b);
    if (!isPng && !isJpeg) {
      reject(rel, 'not a PNG or JPEG file (bad magic bytes)', 'screenshots must start with PNG or JPEG magic bytes');
    }
  }
}

function failOut(message: string): never {
  for (const line of problems) console.error(line);
  console.error(message);
  process.exit(1);
}

const gameSrc = join(root, 'game');
const shotsSrc = join(root, 'screenshots');

// Validate the source trees first, so a rejection names every problem.
validateGame(gameSrc);
validateScreenshots(shotsSrc);
if (problems.length > 0) failOut('dossier rejected: pre-validation failed.');

// Clean, deterministic output: wipe and re-copy in sorted order.
rmSync(outDir, { recursive: true, force: true });
mkdirSync(outDir, { recursive: true });
copyTree(gameSrc, join(outDir, 'game'));
copyTree(shotsSrc, join(outDir, 'screenshots'));

let dossier: Uint8Array;
try {
  dossier = buildDossier(outDir, CAPS);
} catch (err) {
  if (err instanceof DossierError) {
    const extra = (err as unknown as { reasons?: unknown; issues?: unknown }).reasons
      ?? (err as unknown as { issues?: unknown }).issues;
    if (Array.isArray(extra)) {
      for (const item of extra) {
        const text = typeof item === 'string' ? item : JSON.stringify(item);
        problems.push(`REJECTED: ${text}`);
      }
    }
    problems.push(`REJECTED: ${err.message}`);
  } else {
    problems.push(`REJECTED: ${err instanceof Error ? err.message : String(err)}`);
  }
  failOut('dossier rejected: buildDossier refused the entry.');
}

writeFileSync(join(outDir, 'dossier.json'), Buffer.from(dossier));
console.log(`dossier written: ${join(outDir, 'dossier.json')} (${dossier.length} bytes)`);
