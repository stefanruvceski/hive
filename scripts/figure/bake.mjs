// Works out elbows and balance for every exercise and saves them, so the phone only plays them.
//   pnpm figure:bake            all exercises whose movement changed
//   pnpm figure:bake kb-press   one or more, and prints what a real joint could not do
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

import { build } from 'esbuild';

const root = resolve(import.meta.dirname, '../..');
const out = join(root, 'src/modules/health/exercises/moves.json');
const bundle = await build({
  stdin: {
    contents: `export { exercises } from './exercises/library';
      export { Rig } from './figure/rig';
      export { reviewMove, reviewOverlaps } from './figure/review';`,
    resolveDir: join(root, 'src/modules/health'),
  },
  bundle: true,
  write: false,
  format: 'esm',
  platform: 'node',
  tsconfig: join(root, 'tsconfig.json'),
});
const code = bundle.outputFiles[0].text;
const { exercises, Rig, reviewMove, reviewOverlaps } = await import(
  `data:text/javascript;base64,${Buffer.from(code).toString('base64')}`
);

const only = process.argv.slice(2).filter((arg) => !arg.startsWith('-'));
const force = process.argv.includes('--all');
const rig = new Rig(JSON.parse(readFileSync(join(root, 'assets/figure/body.json'), 'utf8')));
const old = existsSync(out) ? JSON.parse(readFileSync(out, 'utf8')) : {};
const round = (list, digits) => list.map((value) => Number(value.toFixed(digits)));
const baked = {};
let problems = 0;
let done = 0;
for (const { id, move, steps } of exercises) {
  const key = createHash('sha1').update(JSON.stringify(move)).digest('hex').slice(0, 10);
  let entry = old[id]?.tracks;
  if (force || old[id]?.key !== key || only.includes(id)) {
    const tracks = rig.prepare(move);
    entry = {
      swivelL: round(tracks.swivelL, 1),
      swivelR: round(tracks.swivelR, 1),
      shiftX: round(tracks.shiftX, 4),
      shiftZ: round(tracks.shiftZ, 4),
    };
    done += 1;
  }
  // Everything the app needs to show it: the authoring code stays out of the bundle.
  baked[id] = { key, steps, move, tracks: entry };
  const found = reviewMove(rig, move, entry);
  problems += found.length;
  for (const { joint, value, over, time } of found) {
    console.log(`${id}: ${joint} ${value}° (${over}° too far) at ${time.toFixed(2)} s`);
  }
  for (const { what, deep, time } of reviewOverlaps(rig, move, entry)) {
    console.log(`${id}: ${what}, ${deep} cm deep at ${time.toFixed(2)} s`);
  }
}
const lines = Object.entries(baked).map(([id, entry]) => `"${id}":${JSON.stringify(entry)}`);
writeFileSync(out, `{\n${lines.join(',\n')}\n}\n`);
// The light list: everything but steps and movement, for screens that only name exercises.
const list = exercises.map(({ steps: _steps, move: _move, ...rest }) => JSON.stringify(rest));
writeFileSync(
  join(root, 'src/modules/health/exercises/catalog.json'),
  `[\n${list.join(',\n')}\n]\n`,
);
console.log(`${done} worked out, ${exercises.length} in all, ${problems} joints out of range`);
