// Ember Vault hand-in: copy game/ and screenshots/ to the output directory
// and write dossier.json with the kit's buildDossier, byte for byte.
// Runs on Node 22 standard library only; MAKEFUN_OUTPUT_DIR stands in for
// /output outside the grader.

import { cpSync, existsSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { buildDossier } from "./vendor/makefun-game.ts";

const repoDir = dirname(fileURLToPath(import.meta.url));
const outputDir = process.env.MAKEFUN_OUTPUT_DIR || "/output";

// Caps from the bounty rules: 160 KiB of dossier text, 4 screenshots of at
// most 256 KiB, game/ within 993 entries, 48 MiB and 1,000-byte paths.
const CAPS = {
  text_max_bytes: 163_840,
  screenshots: { max: 4, max_bytes: 262_144 },
  game_max_files: 993,
  game_max_bytes: 48 * 1024 * 1024,
  game_path_max_bytes: 1000,
};

function handIn(): void {
  for (const name of ["game", "screenshots"]) {
    const source = join(repoDir, name);
    if (!existsSync(source)) throw new Error(`missing ${name}/ beside main.ts`);
    const target = join(outputDir, name);
    rmSync(target, { recursive: true, force: true });
    cpSync(source, target, { recursive: true });
  }
  mkdirSync(outputDir, { recursive: true });
  const dossier = buildDossier(repoDir, CAPS);
  writeFileSync(join(outputDir, "dossier.json"), dossier);
  console.log(`Ember Vault handed in: game/, screenshots/, dossier.json (${dossier.length} bytes) -> ${outputDir}`);
}

handIn();
