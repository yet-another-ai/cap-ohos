import { readdir, stat } from 'node:fs/promises';
import { join, relative, resolve } from 'node:path';
import { create } from 'tar';

import { execute } from './lib/cli.mjs';
import { mkdir } from './lib/fs.mjs';
import { root } from './lib/repo.mjs';

const IGNORED_NAMES = new Set(['.DS_Store', 'oh_modules', '.hvigor', 'build', 'node_modules']);

async function collectFiles(dir, baseDir = dir) {
  const entries = await readdir(dir, { withFileTypes: true });
  const files = [];
  for (const entry of entries) {
    if (IGNORED_NAMES.has(entry.name)) continue;
    const full = join(dir, entry.name);
    if (entry.isDirectory()) {
      files.push(...(await collectFiles(full, baseDir)));
    } else if (entry.isFile() || entry.isSymbolicLink()) {
      const s = await stat(full).catch(() => null);
      if (s) files.push(relative(baseDir, full));
    }
  }
  return files.sort();
}

execute(async () => {
  const assetsDir = resolve(root, 'cli', 'assets');

  const templates = [
    'android-template',
    'ios-pods-template',
    'ios-spm-template',
    'harmony-template',
    'capacitor-cordova-android-plugins',
    'capacitor-cordova-ios-plugins',
  ];

  await mkdir(assetsDir, { recursive: true });

  for (const template of templates) {
    const dest = resolve(assetsDir, template + '.tar.gz');
    const templatePath = resolve(root, template);

    const files = await collectFiles(templatePath);

    await create({ gzip: true, file: dest, cwd: templatePath }, files);

    console.log(`Packed ${dest} (${files.length} files)!`);
  }
});
