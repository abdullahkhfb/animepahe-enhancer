/**
 * @fileoverview Builds the loadable extension into dist/.
 *
 *   node scripts/build.mjs firefox|chromium
 */

import {cp, mkdir, readdir, rm} from 'node:fs/promises';
import console from 'node:console';
import path from 'node:path';
import process from 'node:process';
import {fileURLToPath} from 'node:url';
import {build} from 'esbuild';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const source = path.join(root, 'src');
const dist = path.join(root, 'dist');

const browser = process.argv[2] ?? 'firefox';
if (browser !== 'firefox' && browser !== 'chromium') {
  throw new Error(`Unknown browser: ${browser}`);
}

await rm(dist, {recursive: true, force: true});

// The browser runs these as classic scripts, so each is bundled into one file.
await build({
  entryPoints: {
    background: path.join(source, 'background/background.ts'),
    'content/takeover_cloak': path.join(
      source,
      'content/entry/takeover_cloak.ts',
    ),
    'content/site_page': path.join(source, 'content/entry/site_page.ts'),
    'content/kwik_frame': path.join(source, 'content/entry/kwik_frame.ts'),
  },
  bundle: true,
  format: 'iife',
  target: 'es2022',
  outdir: dist,
});

await build({
  entryPoints: {'popup/popup': path.join(source, 'popup/popup.ts')},
  bundle: true,
  format: 'esm',
  target: 'es2022',
  outdir: dist,
});

/** Copies the files under `from` whose names match into `to`. */
async function copyMatching(from, to, pattern) {
  const entries = await readdir(from, {recursive: true, withFileTypes: true});
  for (const entry of entries) {
    if (!entry.isFile() || !pattern.test(entry.name)) continue;
    const file = path.join(entry.parentPath, entry.name);
    const target = path.join(to, path.relative(from, file));
    await mkdir(path.dirname(target), {recursive: true});
    await cp(file, target);
  }
}

// Font licences (.txt) stay out of the package.
await copyMatching(
  path.join(source, 'popup'),
  path.join(dist, 'popup'),
  /\.(html|css|woff2?|ttf|otf)$/,
);
await copyMatching(
  path.join(source, 'content'),
  path.join(dist, 'content'),
  /\.css$/,
);
await copyMatching(
  path.join(source, 'assets/icons'),
  path.join(dist, 'icons'),
  /\.(png|svg)$/,
);
await cp(
  path.join(root, `manifests/manifest.${browser}.json`),
  path.join(dist, 'manifest.json'),
);

console.log(`Built the ${browser} extension in dist/`);
