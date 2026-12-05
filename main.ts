// Mars Rush 3D entry packager for make.fun best-space-exploration-game-20261204-1200 (Node 22 stdlib).
// Copies static offline files from game/ and curated browser captures from screenshots/ into
// /output (or MAKEFUN_OUTPUT_DIR) and builds /output/dossier.json using vendor/makefun-game.ts.

import {
  closeSync,
  cpSync,
  existsSync,
  lstatSync,
  mkdirSync,
  openSync,
  readdirSync,
  readSync,
  writeFileSync,
} from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  buildDossier,
  DOSSIER_MAX_BYTES,
  DOSSIER_MAX_IMAGES,
  DossierError,
  GAME_PATH_MAX_BYTES,
  INDEX_HTML_MAX_BYTES,
  type DossierCaps,
} from './vendor/makefun-game.ts';

const repoDir = fileURLToPath(new URL('.', import.meta.url));
const targetDir = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

const BOUNTY_CAPS: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

function copyFilteredTree(source: string, destination: string): void {
  mkdirSync(destination, { recursive: true });
  cpSync(source, destination, {
    recursive: true,
    filter: (p) => !p.endsWith('/.DS_Store') && !p.endsWith('\\.DS_Store'),
  });
}

function inspectGateViolations(outDir: string, caps: DossierCaps): string[] {
  const problems: string[] = [];
  const fmt = (n: number): string => n.toLocaleString('en-US');
  const gameRoot = join(outDir, 'game');

  if (!existsSync(gameRoot) || !lstatSync(gameRoot).isDirectory()) {
    problems.push('game/ directory is missing');
  } else {
    let entries = 0;
    let totalBytes = 0;
    let indexBytes: number | null = null;
    const queue = [''];

    while (queue.length > 0) {
      const rel = queue.pop()!;
      const abs = rel ? join(gameRoot, rel) : gameRoot;
      for (const dirent of readdirSync(abs, { withFileTypes: true })) {
        const nextRel = rel ? `${rel}/${dirent.name}` : dirent.name;
        const pathBytes = Buffer.byteLength(nextRel);
        if (pathBytes > (caps.game_path_max_bytes ?? GAME_PATH_MAX_BYTES)) {
          problems.push(`game/${nextRel} path exceeds cap (${fmt(pathBytes)} bytes)`);
        }
        entries += 1;
        const st = lstatSync(join(gameRoot, nextRel));
        if (st.isDirectory()) {
          queue.push(nextRel);
        } else if (st.isFile()) {
          totalBytes += st.size;
          if (nextRel === 'index.html') indexBytes = st.size;
        } else {
          problems.push(`game/${nextRel} is a symlink or special file`);
        }
      }
    }

    if (entries > (caps.game_max_files ?? Infinity)) {
      problems.push(`game/ contains ${fmt(entries)} entries (limit ${fmt(caps.game_max_files!)})`);
    }
    if (totalBytes > (caps.game_max_bytes ?? Infinity)) {
      problems.push(`game/ totals ${fmt(totalBytes)} bytes (limit ${fmt(caps.game_max_bytes!)})`);
    }
    if (indexBytes === null) {
      problems.push('game/index.html is missing');
    } else if (indexBytes > INDEX_HTML_MAX_BYTES) {
      problems.push(`game/index.html is ${fmt(indexBytes)} bytes (limit ${fmt(INDEX_HTML_MAX_BYTES)})`);
    }
  }

  const shotsRoot = join(outDir, 'screenshots');
  const maxShots = Math.min(caps.screenshots?.max ?? DOSSIER_MAX_IMAGES, DOSSIER_MAX_IMAGES);
  const maxBytes = Math.min(caps.screenshots?.max_bytes ?? DOSSIER_MAX_BYTES, DOSSIER_MAX_BYTES);

  if (!existsSync(shotsRoot) || !lstatSync(shotsRoot).isDirectory()) {
    problems.push('screenshots/ directory is missing');
  } else {
    const names = readdirSync(shotsRoot, { withFileTypes: true })
      .filter((d) => d.isFile() && !d.name.startsWith('.'))
      .map((d) => d.name)
      .sort();
    if (names.length === 0) problems.push('screenshots/ has no image files');
    if (names.length > maxShots) problems.push(`screenshots/ has ${names.length} files (limit ${maxShots})`);
    const pngMagic = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    for (const name of names) {
      const abs = join(shotsRoot, name);
      const size = lstatSync(abs).size;
      if (size > maxBytes) {
        problems.push(`screenshots/${name} is ${fmt(size)} bytes (limit ${fmt(maxBytes)})`);
      }
      const head = Buffer.alloc(8);
      const fd = openSync(abs, 'r');
      try {
        readSync(fd, head, 0, 8, 0);
      } finally {
        closeSync(fd);
      }
      const isPng = head.equals(pngMagic);
      const isJpg = head[0] === 0xff && head[1] === 0xd8 && head[2] === 0xff;
      if (!isPng && !isJpg) {
        problems.push(`screenshots/${name} is neither PNG nor JPEG`);
      }
    }
  }
  return problems;
}

function buildEntryOutput(): void {
  mkdirSync(targetDir, { recursive: true });
  copyFilteredTree(join(repoDir, 'game'), join(targetDir, 'game'));

  const screenshotsSrc = join(repoDir, 'screenshots');
  if (existsSync(screenshotsSrc)) {
    copyFilteredTree(screenshotsSrc, join(targetDir, 'screenshots'));
  } else {
    mkdirSync(join(targetDir, 'screenshots'), { recursive: true });
  }

  try {
    const dossierJson = buildDossier(targetDir, BOUNTY_CAPS);
    writeFileSync(join(targetDir, 'dossier.json'), dossierJson);
  } catch (err) {
    if (!(err instanceof DossierError)) throw err;
    const violations = inspectGateViolations(targetDir, BOUNTY_CAPS);
    console.error(
      [
        `Mars Rush 3D main.ts: buildDossier failed (${err.message})`,
        ...violations.map((v) => `  - ${v}`),
      ].join('\n'),
    );
    process.exitCode = 1;
  }
}

buildEntryOutput();
