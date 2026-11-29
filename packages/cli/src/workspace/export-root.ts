import { existsSync, lstatSync, mkdirSync, readFileSync, readdirSync, renameSync, rmdirSync, statSync } from 'fs';
import { basename, dirname, join, relative } from 'path';
import { resolveI18n } from './i18n-config.js';

function stat(path: string) {
  return lstatSync(path, { throwIfNoEntry: false });
}

/**
 * Names in the parent folder of `path` that match its name when upper and lower
 * case are ignored, as macOS and Windows do. Empty if the folder does not exist.
 */
function namesOnDisk(path: string): string[] {
  const parent = dirname(path);
  if (!stat(parent)) return [];
  const name = basename(path).toLowerCase();
  return readdirSync(parent).filter((entry) => entry.toLowerCase() === name);
}

/**
 * Files of `publicDir` that are not in the output as they are. Next.js copies
 * public/ first and then writes the pages and generated files over it.
 */
function replacedPublicFiles(outDir: string, publicDir: string, folder = ''): string[] {
  if (!existsSync(join(publicDir, folder))) return [];
  return readdirSync(join(publicDir, folder)).flatMap((name) => {
    const file = join(folder, name);
    const source = join(publicDir, file);
    // Follows links, as the copy of Next.js does. It fails on broken or cyclic ones.
    if (statSync(source).isDirectory()) return replacedPublicFiles(outDir, publicDir, file);
    // Pages and generated files have no other extensions
    if (!/\.(html|txt|xml)$/i.test(name)) return [];
    const copy = join(outDir, file);
    const unchanged =
      existsSync(copy) && statSync(copy).isFile() && readFileSync(copy).equals(readFileSync(source));
    return unchanged ? [] : [file];
  });
}

/**
 * Move the pages of one locale from `<outDir>/<locale>` to the root of a static
 * export. Existing folders are merged. Files that come from `publicDir` stay where
 * they are. Nothing is overwritten: this throws before anything is moved if a file
 * of `publicDir` was replaced, or if any target is taken, also by a name that
 * differs only in case.
 */
export function moveLocaleToRoot(outDir: string, locale: string, publicDir: string): void {
  const replaced = replacedPublicFiles(outDir, publicDir);
  if (replaced.length > 0) {
    throw new Error(
      `The static export in ${outDir} replaced these files of public/:\n` +
        replaced.map((file) => `    ${join('public', file)}\n`).join('') +
        `  A page or a generated file has the same address.\n` +
        `  Nothing was moved. Rename or remove these files, or change the slug of the page, then build again.`,
    );
  }

  const localeDir = join(outDir, locale);
  const moves: { from: string; to: string }[] = [];
  const targets = new Map<string, string>(); // lower-case target -> target
  const collisions: { from: string; to: string; taken?: string }[] = [];
  const mergedDirs: string[] = [];

  /** Whether `path` is the copy of a file or folder of `publicDir`. */
  function isPublic(path: string): boolean {
    return !!stat(join(publicDir, relative(outDir, path)));
  }

  function hasPages(path: string): boolean {
    if (!stat(path)?.isDirectory()) return !isPublic(path);
    if (!isPublic(path)) return true;
    return readdirSync(path).some((name) => hasPages(join(path, name)));
  }

  function plan(from: string, to: string): void {
    // Public files keep their address, also inside folders that contain pages
    if (!hasPages(from)) return;

    const isDir = stat(from)?.isDirectory() === true;
    const key = to.toLowerCase();
    const names = namesOnDisk(to);
    const planned = targets.get(key);
    const otherCase = [...names, ...(planned ? [basename(planned)] : [])].find(
      (name) => name !== basename(to),
    );
    // A folder with public files cannot be renamed as a whole
    const merge =
      isDir &&
      !planned &&
      !otherCase &&
      key !== localeDir.toLowerCase() &&
      (names.length > 0 ? stat(to)?.isDirectory() === true : isPublic(from));

    if (merge) {
      if (names.length === 0) targets.set(key, to);
      for (const name of readdirSync(from)) plan(join(from, name), join(to, name));
      mergedDirs.push(from);
    } else if (names.length > 0 || planned) {
      collisions.push({ from, to, taken: otherCase });
    } else {
      targets.set(key, to);
      moves.push({ from, to });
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
      .map(({ from, to, taken }) => {
        const note = taken ? `, differs from "${taken}" only in upper and lower case` : '';
        return `    ${relative(outDir, to)} (from ${relative(outDir, from)}${note})`;
      })
      .join('\n');
    throw new Error(
      `Cannot move the default locale "${locale}" to the root of the static export in ${outDir}.\n` +
        `  These paths are already taken:\n${list}\n` +
        `  Nothing was moved. Rename or remove the file in public/, or change the slug of the page, then build again.`,
    );
  }

  if (moves.length === 0) {
    throw new Error(
      `The static export in ${outDir} has no pages for the default locale "${locale}".\n` +
        `  Check i18n.defaultLocale in shipsite.json and the content files of "${locale}".`,
    );
  }

  try {
    for (const { from, to } of moves) {
      mkdirSync(dirname(to), { recursive: true });
      renameSync(from, to);
    }
    const emptied = hasLocaleDir ? [...mergedDirs, localeDir] : mergedDirs;
    for (const dir of emptied) {
      if (readdirSync(dir).length === 0) rmdirSync(dir);
    }
  } catch (error) {
    throw new Error(
      `Moving the default locale "${locale}" to the root of the static export failed: ${(error as Error).message}\n` +
        `  The output in ${outDir} is incomplete. Build the site again before you upload it.`,
      { cause: error },
    );
  }
}

/**
 * A static host has no proxy to rewrite `/` to `/<defaultLocale>`, so the files
 * of the default locale have to be at the root.
 */
export function exportDefaultLocaleToRoot(
  outDir: string,
  config: Parameters<typeof resolveI18n>[0],
  publicDir: string,
): void {
  moveLocaleToRoot(outDir, resolveI18n(config).defaultLocale, publicDir);
}
