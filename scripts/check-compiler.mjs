// React Compiler skips a component it cannot handle and says nothing: the app works, but that
// component re-renders without memoization (rule 05). This fails when any file under src/ is skipped.
//   node scripts/check-compiler.mjs [file…]
import { readdirSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join, relative, sep } from 'node:path';

import { root } from './scaffold-utils.mjs';

// Both come with babel-preset-expo, which is what compiles the app.
const fromPreset = createRequire(
  createRequire(join(root, 'package.json')).resolve('babel-preset-expo/package.json'),
);
const { transformSync } = fromPreset('@babel/core');
const compiler = fromPreset.resolve('babel-plugin-react-compiler');

const isSource = (file) =>
  /\.tsx?$/.test(file) && !/\.test\.tsx?$/.test(file) && !/\.d\.ts$/.test(file);

const files = process.argv.slice(2).length
  ? process.argv.slice(2)
  : readdirSync(join(root, 'src'), { recursive: true, withFileTypes: true })
      .filter((entry) => entry.isFile() && isSource(entry.name))
      .map((entry) => join(entry.parentPath, entry.name));

let compiled = 0;
const skipped = new Set();
for (const path of files) {
  const code = readFileSync(path, 'utf8');
  const file = relative(root, path).split(sep).join('/');
  transformSync(code, {
    filename: path,
    babelrc: false,
    configFile: false,
    code: false,
    parserOpts: { plugins: ['typescript', 'jsx'] },
    plugins: [
      [
        compiler,
        {
          panicThreshold: 'none',
          logger: {
            logEvent(_name, event) {
              if (event.kind === 'CompileSuccess') compiled += 1;
              else if (event.kind === 'CompileError' || event.kind === 'PipelineError') {
                const reason =
                  event.detail?.reason ?? event.detail?.options?.reason ?? event.data ?? 'unknown';
                skipped.add(`${file}:${event.fnLoc?.start.line ?? 1}  ${String(reason)}`);
              }
            },
          },
        },
      ],
    ],
  });
}

if (compiled === 0 && process.argv.length === 2) {
  console.error('React Compiler compiled nothing: this check is broken, not the code.');
  process.exit(1);
}
if (skipped.size > 0) {
  console.error('React Compiler skips these functions (rewrite the construct it names):');
  for (const line of skipped) console.error(`  ${line}`);
  process.exit(1);
}
console.log(`React Compiler: ${compiled} functions compiled, none skipped.`);
