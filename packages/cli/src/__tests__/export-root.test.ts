import { describe, it, expect, afterEach } from 'vitest';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'fs';
import { tmpdir } from 'os';
import { dirname, join, relative } from 'path';
import { exportDefaultLocaleToRoot, moveLocaleToRoot } from '../workspace/export-root';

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

    moveLocaleToRoot(dir, 'de');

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

    moveLocaleToRoot(dir, 'de');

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
    const dir = output(['images/logo.svg', 'blog/cover.png', 'de/blog/post.html', 'de/images/team/photo.png']);

    moveLocaleToRoot(dir, 'de');

    expect(tree(dir)).toEqual({
      'blog/': '',
      'blog/cover.png': 'blog/cover.png',
      'blog/post.html': 'de/blog/post.html',
      'images/': '',
      'images/logo.svg': 'images/logo.svg',
      'images/team/': '',
      'images/team/photo.png': 'de/images/team/photo.png',
    });
  });

  it('handles the layout of trailingSlash: true', () => {
    const dir = output(['de/index.html', 'de/index.txt', 'de/pricing/index.html', 'en/index.html']);

    moveLocaleToRoot(dir, 'de');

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

    moveLocaleToRoot(dir, 'de');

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

    moveLocaleToRoot(dir, 'en');

    expect(tree(dir)).toEqual({ 'index.html': 'en.html', 'index.txt': 'en.txt' });
  });

  it('names every collision and moves nothing', () => {
    const dir = output([
      'de.html',
      'de.txt',
      'de/about.html',
      'de/blog/post.html',
      'de/images/logo.svg',
      'index.html',
      'images/logo.svg',
      'blog',
    ]);
    const before = tree(dir);

    let message = '';
    try {
      moveLocaleToRoot(dir, 'de');
    } catch (error) {
      message = (error as Error).message;
    }

    expect(message).toContain('index.html (from de.html)');
    expect(message).toContain('images/logo.svg (from de/images/logo.svg)');
    expect(message).toContain('blog (from de/blog)');
    expect(message).toContain('Nothing was moved');
    expect(message).toContain('public/');
    expect(message).not.toContain('about.html');
    expect(tree(dir)).toEqual(before);
  });

  it('does not merge a file into a folder', () => {
    const dir = output(['de/feed', 'feed/atom.xml']);
    const before = tree(dir);

    expect(() => moveLocaleToRoot(dir, 'de')).toThrow('feed (from de/feed)');
    expect(tree(dir)).toEqual(before);
  });

  it('detects two pages that would end up at the same path', () => {
    const dir = output(['de.html', 'de/index.html']);
    const before = tree(dir);

    expect(() => moveLocaleToRoot(dir, 'de')).toThrow('index.html (from de/index.html)');
    expect(tree(dir)).toEqual(before);
  });

  it('refuses a folder that would be merged into itself', () => {
    const dir = output(['de/de/page.html']);
    const before = tree(dir);

    expect(() => moveLocaleToRoot(dir, 'de')).toThrow('de (from de/de)');
    expect(tree(dir)).toEqual(before);
  });
});

describe('exportDefaultLocaleToRoot', () => {
  const files = ['de.html', 'de/pricing.html', 'en.html'];

  it.each(['as-needed', 'never'] as const)('moves the default locale with localePrefix %s', (localePrefix) => {
    const dir = output(files);

    exportDefaultLocaleToRoot(dir, { i18n: { defaultLocale: 'de', locales: ['de', 'en'], localePrefix } });

    expect(existsSync(join(dir, 'index.html'))).toBe(true);
    expect(existsSync(join(dir, 'pricing.html'))).toBe(true);
    expect(existsSync(join(dir, 'de'))).toBe(false);
  });

  it('does nothing with localePrefix always', () => {
    const dir = output(files);
    const before = tree(dir);

    exportDefaultLocaleToRoot(dir, { i18n: { defaultLocale: 'de', locales: ['de', 'en'], localePrefix: 'always' } });

    expect(tree(dir)).toEqual(before);
  });

  it('derives the default locale from the pages without i18n', () => {
    const dir = output(files);

    exportDefaultLocaleToRoot(dir, { pages: [{ locales: ['de', 'en'] }] });

    expect(readFileSync(join(dir, 'index.html'), 'utf-8')).toBe('de.html');
    expect(existsSync(join(dir, 'en.html'))).toBe(true);
  });
});
