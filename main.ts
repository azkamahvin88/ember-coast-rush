import {
  copyFileSync,
  existsSync,
  lstatSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { dirname, join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import { buildDossier, DossierError } from "./vendor/makefun-game.ts";

// Ember Coast Rush — entrypoint: hand game/ and screenshots/ to the grader.
// The grader runs this in a fresh container with a read-only /bot (this repo)
// and a writable /output, so the output directory is never under the repo
// and is never wiped: /output is a mount point in the grader, and wiping it
// fails. Outside the grader, MAKEFUN_OUTPUT_DIR stands in for /output.

const root = dirname(fileURLToPath(import.meta.url));
const gameDir = join(root, "game");
const shotsDir = join(root, "screenshots");

const envOut = process.env.MAKEFUN_OUTPUT_DIR;
const outDir = envOut !== undefined && envOut !== "" ? envOut : "/output";

const INDEX_MAX_BYTES = 1024 * 1024;
const GAME_MAX_FILES = 993;
const GAME_MAX_BYTES = 50331648;
const GAME_PATH_MAX_BYTES = 1000;
const SHOTS_MAX = 4;
const SHOT_MAX_BYTES = 262144;
const TEXT_MAX_BYTES = 163840;

const PNG_MAGIC = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
const JPEG_MAGIC = [0xff, 0xd8, 0xff];

function rejectAll(problems: string[], closing: string): never {
  for (const problem of problems) console.error(problem);
  console.error(closing);
  process.exit(1);
}

function collectGameProblems(): string[] {
  const problems: string[] = [];
  if (!existsSync(gameDir)) {
    problems.push("REJECTED: game: missing directory (limit: required)");
    return problems;
  }
  const indexPath = join(gameDir, "index.html");
  if (!existsSync(indexPath)) {
    problems.push("REJECTED: game/index.html: missing (limit: required)");
  } else {
    const size = statSync(indexPath).size;
    if (size > INDEX_MAX_BYTES) {
      problems.push(
        `REJECTED: game/index.html: ${size} bytes (limit: ${INDEX_MAX_BYTES} bytes)`,
      );
    }
  }
  let entries = 0;
  let totalBytes = 0;
  const walk = (dir: string): void => {
    for (const name of readdirSync(dir).sort()) {
      const full = join(dir, name);
      const rel = relative(gameDir, full);
      const info = lstatSync(full);
      if (info.isSymbolicLink() || (!info.isFile() && !info.isDirectory())) {
        problems.push(
          `REJECTED: game/${rel}: not a regular file or directory (limit: regular files only)`,
        );
        continue;
      }
      entries += 1;
      const relBytes = Buffer.byteLength(rel, "utf8");
      if (relBytes > GAME_PATH_MAX_BYTES) {
        problems.push(
          `REJECTED: game/${rel}: path is ${relBytes} bytes (limit: ${GAME_PATH_MAX_BYTES} bytes)`,
        );
      }
      if (info.isDirectory()) {
        walk(full);
      } else {
        totalBytes += info.size;
      }
    }
  };
  walk(gameDir);
  if (entries > GAME_MAX_FILES) {
    problems.push(
      `REJECTED: game: ${entries} entries (limit: ${GAME_MAX_FILES} entries)`,
    );
  }
  if (totalBytes > GAME_MAX_BYTES) {
    problems.push(
      `REJECTED: game: ${totalBytes} bytes (limit: ${GAME_MAX_BYTES} bytes)`,
    );
  }
  return problems;
}

function collectShotProblems(): string[] {
  const problems: string[] = [];
  if (!existsSync(shotsDir)) {
    problems.push("REJECTED: screenshots: missing directory (limit: required)");
    return problems;
  }
  const names = readdirSync(shotsDir).sort();
  if (names.length < 1 || names.length > SHOTS_MAX) {
    problems.push(
      `REJECTED: screenshots: ${names.length} files (limit: 1 to ${SHOTS_MAX} files)`,
    );
  }
  for (const name of names) {
    const full = join(shotsDir, name);
    const info = lstatSync(full);
    if (!info.isFile() || info.isSymbolicLink()) {
      problems.push(
        `REJECTED: screenshots/${name}: not a regular file (limit: regular files only)`,
      );
      continue;
    }
    const lower = name.toLowerCase();
    if (
      !lower.endsWith(".jpg") &&
      !lower.endsWith(".jpeg") &&
      !lower.endsWith(".png")
    ) {
      problems.push(
        `REJECTED: screenshots/${name}: bad extension (limit: .jpg, .jpeg or .png)`,
      );
      continue;
    }
    if (info.size > SHOT_MAX_BYTES) {
      problems.push(
        `REJECTED: screenshots/${name}: ${info.size} bytes (limit: ${SHOT_MAX_BYTES} bytes)`,
      );
    }
    const head = readFileSync(full).subarray(0, 8);
    const isPng = PNG_MAGIC.every((byte, i) => head[i] === byte);
    const isJpeg = JPEG_MAGIC.every((byte, i) => head[i] === byte);
    if (!isPng && !isJpeg) {
      problems.push(
        `REJECTED: screenshots/${name}: not PNG or JPEG magic bytes (limit: PNG or JPEG)`,
      );
    }
  }
  return problems;
}

function copyTree(src: string, dst: string): void {
  mkdirSync(dst, { recursive: true });
  for (const name of readdirSync(src).sort()) {
    const from = join(src, name);
    const to = join(dst, name);
    if (lstatSync(from).isDirectory()) {
      copyTree(from, to);
    } else {
      copyFileSync(from, to);
    }
  }
}

const problems = [...collectGameProblems(), ...collectShotProblems()];
if (problems.length > 0) {
  rejectAll(problems, "dossier rejected: pre-validation failed.");
}

// Never wipe outDir: in the grader it is a mount point, and removing it
// fails. The grader always starts with an empty output directory, so
// creating it and copying over its contents is enough.
mkdirSync(outDir, { recursive: true });
copyTree(gameDir, join(outDir, "game"));
copyTree(shotsDir, join(outDir, "screenshots"));

let dossier: Uint8Array;
try {
  dossier = buildDossier(outDir, {
    text_max_bytes: TEXT_MAX_BYTES,
    screenshots: { max: SHOTS_MAX, max_bytes: SHOT_MAX_BYTES },
    game_max_files: GAME_MAX_FILES,
    game_max_bytes: GAME_MAX_BYTES,
    game_path_max_bytes: GAME_PATH_MAX_BYTES,
  });
} catch (err) {
  if (err instanceof DossierError) {
    console.error(
      `REJECTED: ${err.message}${err.limit ? ` (limit: ${err.limit})` : ""}`,
    );
  } else if (err instanceof Error) {
    console.error(`REJECTED: ${err.message}`);
  } else {
    console.error(`REJECTED: ${String(err)}`);
  }
  console.error("dossier rejected: buildDossier refused the entry.");
  process.exit(1);
}

const dossierPath = join(outDir, "dossier.json");
writeFileSync(dossierPath, dossier);
console.log(`dossier written: ${dossierPath} (${dossier.length} bytes)`);
