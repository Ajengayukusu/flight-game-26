// Zephyr Run — hand-in program (Node 22, standard library only).
//
// The deliverable is the static game in game/ plus the maker's screenshots
// in screenshots/. This program copies both into the output directory and
// writes dossier.json there with the kit's buildDossier, exactly as the
// bounty requires. The grader runs it twice and expects identical bytes,
// so it does nothing time- or random-dependent: copy, summarise, done.
//
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts

import { cpSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier } from './vendor/makefun-game.ts';

const repoDir = dirname(fileURLToPath(import.meta.url));
const outputDir = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

// The gate's own limits, handed to the dossier builder so an entry that
// would fail the gate fails here first, on the maker's machine.
const DOSSIER_LIMITS = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

function handIn() {
  mkdirSync(outputDir, { recursive: true });
  cpSync(join(repoDir, 'game'), join(outputDir, 'game'), { recursive: true });

  const shotsFrom = join(repoDir, 'screenshots');
  const shotsTo = join(outputDir, 'screenshots');
  mkdirSync(shotsTo, { recursive: true });
  if (existsSync(shotsFrom)) cpSync(shotsFrom, shotsTo, { recursive: true });

  const dossier = buildDossier(outputDir, DOSSIER_LIMITS);
  writeFileSync(join(outputDir, 'dossier.json'), dossier);
  console.log(`zephyr-run: handed in game/ + screenshots/ with a ${dossier.length}-byte dossier.json`);
}

handIn();
