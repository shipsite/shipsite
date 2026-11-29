import { describe, it, expect, afterEach } from 'vitest';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'fs';
import { tmpdir } from 'os';
import { dirname, join, resolve } from 'path';
import { generatePage } from '../workspace/generators/page';
import type { GeneratorContext } from '../workspace/types';

const dirs: string[] = [];

afterEach(() => {
  for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true, force: true });
});

function project(files: Record<string, string> = {}, template = 'custom'): GeneratorContext {
  const rootDir = mkdtempSync(join(tmpdir(), 'shipsite-generators-'));
  dirs.push(rootDir);
  for (const [file, source] of Object.entries(files)) {
    mkdirSync(dirname(join(rootDir, file)), { recursive: true });
    writeFileSync(join(rootDir, file), source);
  }
  const shipSiteDir = join(rootDir, '.shipsite');
  const srcDir = join(shipSiteDir, 'src');
  mkdirSync(join(srcDir, 'app', '[locale]', '[[...slug]]'), { recursive: true });
  const config = {
    name: 'Example',
    url: 'https://example.com',
    template,
    i18n: { defaultLocale: 'de', locales: ['de', 'en'], localePrefix: 'as-needed' },
  };
  return { rootDir, shipSiteDir, srcDir, config, mode: 'build' };
}

describe('generated page metadata', () => {
  it.each(['custom', 'shipsite'])('adds the share image for the %s template', (template) => {
    const ctx = project({}, template);
    generatePage(ctx);
    const source = readFileSync(join(ctx.srcDir, 'app', '[locale]', '[[...slug]]', 'page.tsx'), 'utf-8');

    expect(source).toContain('const image = frontmatter.image || config.ogImage;');
    expect(source).toContain('...(image ? { images: [image] } : {}),');
    expect(source).toContain(
      "...(image ? { twitter: { card: 'summary_large_image', images: [image] } } : {}),",
    );
    expect(source).toContain('isNoIndexPage(pageConfig) && { robots: { index: false, follow: true } }');
  });
});
