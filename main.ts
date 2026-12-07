// Token Radar — main.ts
//
// The entry point the make.fun grader runs: `node /bot/main.ts` on Node 22,
// no network, the repository read-only at /bot, the sealed snapshot at
// /input/snapshot.json, an empty writable output directory in
// MAKEFUN_OUTPUT_DIR. It must exit 0 within 120 s and be deterministic: two
// runs produce byte-identical output.
//
// What it hands in, in order:
//   1. Reads the sealed snapshot and scores every pre-token protocol with
//      the model in lib/model.ts (fitted size curve, held-out tests, launch
//      odds), writing the ranked board to /output/board.json.
//   2. Writes /output/data.js, the dashboard's dataset, from the same board.
//   3. Copies this repository's dashboard/ and screenshots/ into /output.
//   4. Writes /output/dossier.json with buildDossier from the vendored
//      make.fun library (vendor/makefun-board.ts, the kit's copy, unchanged).
//      The dossier is what the judge reads: the screenshots plus the
//      dashboard's source.
//   5. Every output file is 0644 and every directory it creates inside the
//      output is 0755, so the grader can read them as another user.
//
// One rule the first space-game entry learned the hard way: NEVER chmod the
// output directory itself. The grader mounts it owned by root, and chmod on
// it fails with EPERM and the run exits 1. This program only creates it
// (mkdir, recursive) and chmods what it makes inside it.
//
// No timestamps, no randomness, no network, no environment secrets, no eval
// and no dynamic import. Nothing is read from outside this repository except
// the sealed snapshot the grader mounts at /input.
//
// Outside the grader's container, MAKEFUN_OUTPUT_DIR stands in for /output:
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts --input ../input/snapshot.json

import {
  chmodSync,
  copyFileSync,
  existsSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { boardIssue, buildRadar, dataScript, parseSnapshot } from './lib/model.ts';
import { buildDossier, DossierError } from './vendor/makefun-board.ts';

const here = fileURLToPath(new URL('.', import.meta.url));

/** The scorer's own caps (reference/gate.json): the text cap shapes the bytes, the rest refuse. */
const TEXT_MAX_BYTES = 65_536;
const SCREENSHOT_CAPS = { max: 4, max_bytes: 524_288 };
const DASHBOARD_CAPS = { max_files: 400, max_bytes: 4_194_304 };
const IMAGE_NAME = /^[A-Za-z0-9_][A-Za-z0-9._-]{0,127}$/;

/** --name <value> out of the arguments, or the fallback. */
function arg(name: string, fallback: string): string {
  const at = process.argv.indexOf(`--${name}`);
  if (at >= 0 && at + 1 < process.argv.length) return process.argv[at + 1]!;
  const withEquals = process.argv.find((a) => a.startsWith(`--${name}=`));
  return withEquals === undefined ? fallback : withEquals.slice(name.length + 3);
}

const inputArg = arg('input', '/input');
const inputFile = inputArg.endsWith('.json') ? inputArg : join(inputArg, 'snapshot.json');
if (!existsSync(inputFile)) {
  process.stderr.write(`token radar: no snapshot at ${inputFile}: pass --input <snapshot.json|directory> or mount the sealed /input\n`);
  process.exit(2);
}
const out = arg('output', process.env.MAKEFUN_OUTPUT_DIR ?? '/output');

const snapshot = parseSnapshot(readFileSync(inputFile, 'utf8'));
const { board, radar } = buildRadar(snapshot);
const issue = boardIssue(board, snapshot);
if (issue !== null) {
  process.stderr.write(`token radar: the model wrote a board the gate refuses: ${issue}\n`);
  process.exit(1);
}

// Create the output directory, but NEVER chmod it: the grader mounts it
// owned by root, and chmod on it fails with EPERM. Only what this program
// makes inside it gets a mode.
mkdirSync(out, { recursive: true });

/** Write a file into the output at mode 0644. */
function write0644(path: string, data: string | Uint8Array): void {
  writeFileSync(path, data);
  chmodSync(path, 0o644);
}

write0644(join(out, 'board.json'), `${JSON.stringify({ rows: board })}\n`);
write0644(join(out, 'data.js'), dataScript(radar));

/** Copy one directory's regular files into `to` at 0644, skipping names that start with a dot. */
function copyFiles(from: string, to: string): string[] {
  if (!existsSync(from)) return [];
  mkdirSync(to, { recursive: true });
  chmodSync(to, 0o755);
  const copied: string[] = [];
  for (const name of readdirSync(from).sort()) {
    if (name.startsWith('.')) continue;
    const path = join(from, name);
    if (!statSync(path).isFile()) continue;
    copyFileSync(path, join(to, name));
    chmodSync(join(to, name), 0o644);
    copied.push(name);
  }
  return copied;
}

copyFiles(join(here, 'dashboard'), join(out, 'dashboard'));
const shots = copyFiles(join(here, 'screenshots'), join(out, 'screenshots'));
if (shots.length < 3) {
  process.stderr.write(`token radar: screenshots/ holds ${shots.length} image${shots.length === 1 ? '' : 's'}: hand in 3, the board, a detail view and a filtered view\n`);
  process.exit(1);
}
for (const name of shots) {
  if (!IMAGE_NAME.test(name)) {
    process.stderr.write(`token radar: screenshots/${name}: a name is letters, digits and . _ -, 1 to 128 characters\n`);
    process.exit(1);
  }
}

// The dossier is written last: the scorer rebuilds it from this /output and compares bytes.
let dossier: Uint8Array;
try {
  dossier = buildDossier(out, { text_max_bytes: TEXT_MAX_BYTES, screenshots: SCREENSHOT_CAPS, dashboard: DASHBOARD_CAPS });
} catch (err) {
  if (err instanceof DossierError) {
    process.stderr.write(`token radar: no dossier.json written: ${err.message}\n`);
    process.exit(1);
  }
  throw err;
}
write0644(join(out, 'dossier.json'), dossier);

process.stdout.write(
  `token radar: ${snapshot.protocols.length} protocols, ${snapshot.watchlist.length} on the watchlist, ${board.length} rows scored (${radar.early_size} early, ${radar.coverage.live_total} live set aside)\n` +
    `token radar: wrote ${join(out, 'board.json')}, ${join(out, 'data.js')}, ${join(out, 'dashboard')}, ${join(out, 'screenshots')} (${shots.length} images) and ${join(out, 'dossier.json')}\n`,
);
