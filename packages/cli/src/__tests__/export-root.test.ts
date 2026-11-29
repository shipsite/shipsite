import { describe, it, expect, vi, afterEach } from 'vitest';
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  renameSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from 'fs';
import { tmpdir } from 'os';
import { dirname, join, relative } from 'path';
import { exportDefaultLocaleToRoot, moveLocaleToRoot } from '../workspace/export-root';

vi.mock('fs', async (importOriginal) => {
  const fs = await importOriginal<typeof import('fs')>();
  return { ...fs, renameSync: vi.fn(fs.renameSync) };
});

const dirs: string[] = [];

afterEach(() => {
  for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true, force: true });
});

/** Create an output folder in which every file contains its own initial path. */
function output(files: string[]): string {
  const dir = mkdtempSync(join(tmpdir(), 'shipsite-export-'));
  dirs.push(dir);
  for (const file of files) {
    mkdirSync(dirname(join(dir, file)), { recursive: true });
    writeFileSync(join(dir, file), file);
  }
  return dir;
}

/**
 * Move `de` of an output folder to its root. `publicFiles` are the files of the
 * public folder, which a static export copies to the output.
 */
function move(files: string[], publicFiles: string[] = []): string {
  const dir = output([...files, ...publicFiles]);
  moveLocaleToRoot(dir, 'de', output(publicFiles));
  return dir;
}

/** The same for a move that has to fail without changing anything. */
function failedMove(files: string[], publicFiles: string[] = []): string {
  return failure(output([...files, ...publicFiles]), output(publicFiles));
}

/**
 * Move `de` after a page or a generated file was written over the copy of every
 * file in `replaced`. Returns the message of the failure.
 */
function replacedMove(files: string[], replaced: string[], publicFiles: string[] = []): string {
  const dir = output([...files, ...replaced, ...publicFiles]);
  for (const file of replaced) writeFileSync(join(dir, file), 'written by Next.js');
  return failure(dir, output([...replaced, ...publicFiles]));
}

function failure(dir: string, publicDir: string): string {
  const before = tree(dir);

  let message = '';
  try {
    moveLocaleToRoot(dir, 'de', publicDir);
  } catch (error) {
    message = (error as Error).message;
  }

  expect(message).not.toBe('');
  expect(tree(dir)).toEqual(before);
  return message;
}

/** Map of every file and folder (trailing slash) to the file content. */
function tree(root: string, dir = root): Record<string, string> {
  const result: Record<string, string> = {};
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) {
      result[`${relative(root, path)}/`] = '';
      Object.assign(result, tree(root, path));
    } else {
      result[relative(root, path)] = readFileSync(path, 'utf-8');
    }
  }
  return result;
}

describe('moveLocaleToRoot', () => {
  it('moves the start page and the content of the locale folder to the root', () => {
    const dir = output(['de.html', 'de.txt', 'de/__next._tree.txt', 'de/pricing.html', 'de/pricing.txt', '404.html']);

    moveLocaleToRoot(dir, 'de', join(dir, 'no-public'));

    expect(tree(dir)).toEqual({
      '404.html': '404.html',
      '__next._tree.txt': 'de/__next._tree.txt',
      'index.html': 'de.html',
      'index.txt': 'de.txt',
      'pricing.html': 'de/pricing.html',
      'pricing.txt': 'de/pricing.txt',
    });
  });

  it('moves nested pages', () => {
    const dir = output([
      'de.html',
      'de/blog.html',
      'de/blog/__next._tree.txt',
      'de/blog/first-post.html',
      'de/blog/first-post/__next._tree.txt',
    ]);

    moveLocaleToRoot(dir, 'de', join(dir, 'no-public'));

    expect(tree(dir)).toEqual({
      'blog/': '',
      'blog.html': 'de/blog.html',
      'blog/__next._tree.txt': 'de/blog/__next._tree.txt',
      'blog/first-post/': '',
      'blog/first-post.html': 'de/blog/first-post.html',
      'blog/first-post/__next._tree.txt': 'de/blog/first-post/__next._tree.txt',
      'index.html': 'de.html',
    });
  });

  it('merges into folders that already exist', () => {
    const dir = move(
      ['de.html', 'de/blog/post.html', 'de/images/team.html'],
      ['images/logo.svg', 'blog/cover.png'],
    );

    expect(tree(dir)).toEqual({
      'blog/': '',
      'blog/cover.png': 'blog/cover.png',
      'blog/post.html': 'de/blog/post.html',
      'images/': '',
      'images/logo.svg': 'images/logo.svg',
      'images/team.html': 'de/images/team.html',
      'index.html': 'de.html',
    });
  });

  it('handles the layout of trailingSlash: true', () => {
    const dir = output(['de/index.html', 'de/index.txt', 'de/pricing/index.html', 'en/index.html']);

    moveLocaleToRoot(dir, 'de', join(dir, 'no-public'));

    expect(tree(dir)).toEqual({
      'en/': '',
      'en/index.html': 'en/index.html',
      'index.html': 'de/index.html',
      'index.txt': 'de/index.txt',
      'pricing/': '',
      'pricing/index.html': 'de/pricing/index.html',
    });
  });

  it('leaves other locales where they are', () => {
    const dir = output(['de.html', 'de/pricing.html', 'en.html', 'en.txt', 'en/pricing.html', 'fr/tarifs.html']);

    moveLocaleToRoot(dir, 'de', join(dir, 'no-public'));

    expect(tree(dir)).toEqual({
      'en/': '',
      'en.html': 'en.html',
      'en.txt': 'en.txt',
      'en/pricing.html': 'en/pricing.html',
      'fr/': '',
      'fr/tarifs.html': 'fr/tarifs.html',
      'index.html': 'de.html',
      'pricing.html': 'de/pricing.html',
    });
  });

  it('handles a site that only has a start page', () => {
    const dir = output(['en.html', 'en.txt']);

    moveLocaleToRoot(dir, 'en', join(dir, 'no-public'));

    expect(tree(dir)).toEqual({ 'index.html': 'en.html', 'index.txt': 'en.txt' });
  });

  it('names every collision and moves nothing', () => {
    const message = failedMove(
      ['de.html', 'de.txt', 'de/about.html', 'de/blog/post.html', 'de/pricing.html'],
      ['index.html', 'pricing.html', 'blog'],
    );

    expect(message).toContain('index.html (from de.html)');
    expect(message).toContain('pricing.html (from de/pricing.html)');
    expect(message).toContain('blog (from de/blog)');
    expect(message).toContain('Nothing was moved');
    expect(message).toContain('public/');
    expect(message).not.toContain('about.html');
  });

  it('does not merge a file into a folder', () => {
    expect(failedMove(['de/feed'], ['feed/atom.xml'])).toContain('feed (from de/feed)');
  });

  it('detects two pages that would end up at the same path', () => {
    expect(failedMove(['de.html', 'de/index.html'])).toContain('index.html (from de/index.html)');
  });

  it('refuses a folder that would be merged into itself', () => {
    expect(failedMove(['de/de/page.html'])).toContain('de (from de/de)');
  });

  it('explains a failed rename and keeps the original message', () => {
    const dir = output(['de.html', 'de/pricing.html']);
    vi.mocked(renameSync).mockImplementationOnce(() => {
      throw new Error('EPERM: operation not permitted');
    });

    let message = '';
    try {
      moveLocaleToRoot(dir, 'de', join(dir, 'no-public'));
    } catch (error) {
      message = (error as Error).message;
    }

    expect(message).toContain('default locale "de"');
    expect(message).toContain('EPERM: operation not permitted');
    expect(message).toContain(`The output in ${dir} is incomplete. Build the site again before you upload it.`);
  });
});

// Next.js copies public/ first and then writes pages and generated files over it
describe('public files that were replaced', () => {
  it.each([
    ['a start page with trailingSlash', ['de/pricing/index.html'], 'de/index.html'],
    ['a page', ['de.html'], 'de/preise.html'],
    ['the data of a page', ['de.html'], 'de/preise.txt'],
    ['a page with trailingSlash', ['de/index.html'], 'de/preise/index.html'],
    ['the start page', ['de/pricing.html'], 'de.html'],
    // On macOS and Windows, the page is written into the file with the other case
    ['a page whose name differs in case', ['de.html'], 'de/Preise.html'],
    ['a page of another locale', ['de.html'], 'en/pricing.html'],
    ['a generated file', ['de.html'], 'sitemap.xml'],
    ['a file with an extension in upper case', ['de.html'], 'de/PREISE.HTML'],
    ['the 404 page', ['de.html'], '404.html'],
  ])('stop the move: %s', (_, files, file) => {
    const message = replacedMove(files, [file]);

    expect(message).toContain(`    public/${file}\n`);
    expect(message).toContain('A page or a generated file has the same address');
    expect(message).toContain('Nothing was moved');
  });

  it('stop the move if the other content has the same size', () => {
    const dir = output(['de.html', 'de/preise.html']);
    writeFileSync(join(dir, 'de/preise.html'), 'xx/preise.html');
    expect(readFileSync(join(dir, 'de/preise.html')).length).toBe('de/preise.html'.length);

    expect(failure(dir, output(['de/preise.html']))).toContain('public/de/preise.html');
  });

  it('are all named, and no others', () => {
    const message = replacedMove(
      ['de.html', 'de.txt', 'de/about.html'],
      ['de/preise.html', 'de/preise.txt', 'robots.txt'],
      ['de/brochure.html', 'llms.txt', 'index.html'],
    );

    expect(message.split('\n').filter((line) => line.startsWith('    '))).toEqual(
      expect.arrayContaining(['    public/de/preise.html', '    public/de/preise.txt', '    public/robots.txt']),
    );
    expect(message.split('\n').filter((line) => line.startsWith('    '))).toHaveLength(3);
  });

  it('include files that are not in the output at all', () => {
    const dir = output(['de.html', 'de/pricing.html']);

    expect(failure(dir, output(['de/notes.txt']))).toContain('public/de/notes.txt');
  });

  it('are found behind links', () => {
    const publicDir = output([]);
    symlinkSync(output(['preise.html']), join(publicDir, 'de'));
    const dir = output(['de.html', 'de/preise.html']);

    expect(failure(dir, publicDir)).toContain('public/de/preise.html');
  });

  it('are only compared if Next.js could have written them', () => {
    const dir = output(['de.html', 'de/photo.png']);
    writeFileSync(join(dir, 'de/photo.png'), 'changed');

    moveLocaleToRoot(dir, 'de', output(['de/photo.png']));

    expect(existsSync(join(dir, 'index.html'))).toBe(true);
  });
});

describe('public files named like the start page', () => {
  it('are no collision with trailingSlash', () => {
    const dir = move(['de/index.html', 'de/index.txt'], ['de.html', 'de.txt']);

    expect(tree(dir)).toEqual({
      'de.html': 'de.html',
      'de.txt': 'de.txt',
      'index.html': 'de/index.html',
      'index.txt': 'de/index.txt',
    });
  });

  it('do not hide that the locale has no pages', () => {
    expect(failedMove(['en.html'], ['de.html', 'de.txt'])).toContain('no pages for the default locale "de"');
  });
});

describe('files of public/<locale>', () => {
  it('stay where they are', () => {
    const dir = move(['de.html', 'de/pricing.html'], ['de/brochure.pdf', 'de/downloads/list.pdf']);

    expect(tree(dir)).toEqual({
      'de/': '',
      'de/brochure.pdf': 'de/brochure.pdf',
      'de/downloads/': '',
      'de/downloads/list.pdf': 'de/downloads/list.pdf',
      'index.html': 'de.html',
      'pricing.html': 'de/pricing.html',
    });
  });

  it('do not collide with files of the same name in public/', () => {
    const dir = move(
      ['de.html'],
      ['.DS_Store', 'og.png', 'images/logo.svg', 'de/.DS_Store', 'de/og.png', 'de/images/logo.svg'],
    );

    expect(readFileSync(join(dir, 'og.png'), 'utf-8')).toBe('og.png');
    expect(readFileSync(join(dir, 'de/og.png'), 'utf-8')).toBe('de/og.png');
    expect(readFileSync(join(dir, 'de/images/logo.svg'), 'utf-8')).toBe('de/images/logo.svg');
  });

  it('stay in a folder whose pages move', () => {
    const dir = move(
      ['de.html', 'de/blog/post.html', 'de/blog/archive/old.html'],
      ['de/blog/cover.png'],
    );

    expect(tree(dir)).toEqual({
      'blog/': '',
      'blog/archive/': '',
      'blog/archive/old.html': 'de/blog/archive/old.html',
      'blog/post.html': 'de/blog/post.html',
      'de/': '',
      'de/blog/': '',
      'de/blog/cover.png': 'de/blog/cover.png',
      'index.html': 'de.html',
    });
  });

  it('leave no empty folder behind once the pages are gone', () => {
    const publicDir = output([]);
    mkdirSync(join(publicDir, 'de/blog'), { recursive: true });
    const dir = output(['de.html', 'de/blog/post.html']);

    moveLocaleToRoot(dir, 'de', publicDir);

    expect(tree(dir)).toEqual({ 'blog/': '', 'blog/post.html': 'de/blog/post.html', 'index.html': 'de.html' });
  });

  it('are no collision if only their folder differs in case from a root folder', () => {
    const dir = move(['de.html'], ['images/logo.svg', 'de/Images/logo.svg']);

    expect(existsSync(join(dir, 'de/Images/logo.svg'))).toBe(true);
    expect(existsSync(join(dir, 'index.html'))).toBe(true);
  });

  it('do not hide that pages next to them cannot move', () => {
    const message = failedMove(['de.html', 'de/blog/post.html'], ['blog', 'de/blog/cover.png']);

    expect(message).toContain('blog (from de/blog)');
  });
});

// These have to fail on every file system, also where names are case-sensitive
describe('names that differ only in upper and lower case', () => {
  it('stops a page with the slug Index', () => {
    const message = failedMove(['de.html', 'de/Index.html']);

    expect(message).toContain(
      'Index.html (from de/Index.html, differs from "index.html" only in upper and lower case)',
    );
  });

  it('stops a slug that starts with the locale', () => {
    const message = failedMove(['de.html', 'de/about.html', 'de/DE/berlin.html']);

    expect(message).toContain('DE (from de/DE, differs from "de" only in upper and lower case)');
  });

  it.each([
    [['de.html', 'de/blog/post.html'], ['Blog/cover.png'], 'blog (from de/blog, differs from "Blog"'],
    [['de.html', 'de/about.html'], ['About.html'], 'about.html (from de/about.html, differs from "About.html"'],
    [['de.html', 'de/images/team/index.html'], ['images/Team/photo.png'], 'images/team (from de/images/team,'],
    [['de.html', 'de/blog/post.html'], ['Blog/cover.png', 'de/blog/cover.png'], 'blog (from de/blog, differs from "Blog"'],
  ])('reports %j next to %j', (files, publicFiles, expected) => {
    expect(failedMove(files, publicFiles)).toContain(expected);
  });
});

describe('a locale without pages', () => {
  it.each([
    { name: 'no output', files: [] },
    { name: 'other locales only', files: ['en.html', 'en/pricing.html'] },
  ])('is an error: $name', ({ files }) => {
    const message = failedMove(files);

    expect(message).toContain('no pages for the default locale "de"');
    expect(message).toContain('i18n.defaultLocale');
    expect(message).toContain('content files');
  });

  it('is an error if its folder only has public files', () => {
    expect(failedMove(['en.html'], ['de/brochure.pdf'])).toContain('no pages for the default locale "de"');
  });
});

describe('exportDefaultLocaleToRoot', () => {
  const files = ['de.html', 'de/pricing.html', 'en.html'];

  it.each(['as-needed', 'never'] as const)('moves the default locale with localePrefix %s', (localePrefix) => {
    const dir = output(files);
    const config = { i18n: { defaultLocale: 'de', locales: ['de', 'en'], localePrefix } };

    exportDefaultLocaleToRoot(dir, config, join(dir, 'no-public'));

    expect(existsSync(join(dir, 'index.html'))).toBe(true);
    expect(existsSync(join(dir, 'pricing.html'))).toBe(true);
    expect(existsSync(join(dir, 'de'))).toBe(false);
  });

  it('derives the default locale from the pages without i18n', () => {
    const dir = output(files);

    exportDefaultLocaleToRoot(dir, { pages: [{ locales: ['de', 'en'] }] }, join(dir, 'no-public'));

    expect(readFileSync(join(dir, 'index.html'), 'utf-8')).toBe('de.html');
    expect(existsSync(join(dir, 'en.html'))).toBe(true);
  });
});
