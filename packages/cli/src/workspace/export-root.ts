import { lstatSync, readdirSync, renameSync, rmdirSync } from 'fs';
import { join, relative } from 'path';
import { resolveI18n } from './i18n-config.js';

function stat(path: string) {
  return lstatSync(path, { throwIfNoEntry: false });
}

/**
 * Move the pages of one locale from `<outDir>/<locale>` to the root of a static
 * export. Existing folders are merged. Files are never overwritten: if any target
 * is taken, this throws before anything is moved.
 */
export function moveLocaleToRoot(outDir: string, locale: string): void {
  const localeDir = join(outDir, locale);
  const moves = new Map<string, string>(); // target -> source
  const collisions: { from: string; to: string }[] = [];
  const mergedDirs: string[] = [];

  function plan(from: string, to: string): void {
    const target = stat(to);
    if (stat(from)?.isDirectory() && target?.isDirectory() && to !== localeDir) {
      for (const name of readdirSync(from)) plan(join(from, name), join(to, name));
      mergedDirs.push(from);
    } else if (target || moves.has(to)) {
      collisions.push({ from, to });
    } else {
      moves.set(to, from);
    }
  }

  for (const ext of ['html', 'txt']) {
    const page = join(outDir, `${locale}.${ext}`);
    if (stat(page)) plan(page, join(outDir, `index.${ext}`));
  }

  const hasLocaleDir = stat(localeDir)?.isDirectory() === true;
  if (hasLocaleDir) {
    for (const name of readdirSync(localeDir)) plan(join(localeDir, name), join(outDir, name));
  }

  if (collisions.length > 0) {
    const list = collisions
      .map(({ from, to }) => `    ${relative(outDir, to)} (from ${relative(outDir, from)})`)
      .join('\n');
    throw new Error(
      `Cannot move the default locale "${locale}" to the root of the static export in ${outDir}.\n` +
        `  These paths are already taken:\n${list}\n` +
        `  Nothing was moved. Rename or remove the file in public/, or change the slug of the page, then build again.`,
    );
  }

  for (const [to, from] of moves) renameSync(from, to);
  for (const dir of mergedDirs) rmdirSync(dir);
  if (hasLocaleDir) rmdirSync(localeDir);
}

/**
 * A static host has no proxy to rewrite `/` to `/<defaultLocale>`, so the files
 * of the default locale have to be at the root unless every locale has a prefix.
 */
export function exportDefaultLocaleToRoot(
  outDir: string,
  config: Parameters<typeof resolveI18n>[0],
): void {
  const { defaultLocale, localePrefix } = resolveI18n(config);
  if (localePrefix === 'always') return;
  moveLocaleToRoot(outDir, defaultLocale);
}
