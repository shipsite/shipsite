import { describe, it, expect, afterEach } from 'vitest';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'fs';
import { tmpdir } from 'os';
import { dirname, join, resolve } from 'path';
import { generateLayout } from '../workspace/generators/layout';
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

function notFoundFile(ctx: GeneratorContext): string {
  generateLayout(ctx);
  return readFileSync(join(ctx.srcDir, 'app', 'not-found.tsx'), 'utf-8');
}

/** Resolve the relative imports of the generated not-found page. */
function imports(ctx: GeneratorContext, source: string): string[] {
  return [...source.matchAll(/^import (?:\w+ from )?'(\.[^']+)';$/gm)].map(([, path]) =>
    resolve(ctx.srcDir, 'app', path),
  );
}

const component = 'export default function Component() { return null; }\n';

describe('generated root not-found page', () => {
  const plain = notFoundFile(project());

  it('is the plain page without a NotFound component', () => {
    const source = notFoundFile(project({ 'components/Layout.tsx': component }));

    expect(source).toBe(plain);
    expect(source).toContain('<html lang="de">');
    expect(source).toContain('404 — Page Not Found');
    expect(source).not.toContain('import');
  });

  it.each(['tsx', 'jsx'])('renders components/NotFound.%s without a Layout', (ext) => {
    const ctx = project({ [`components/NotFound.${ext}`]: component });
    const source = notFoundFile(ctx);

    expect(source).toContain('<html lang="de" suppressHydrationWarning>');
    expect(source).toContain('<body>\n        <NotFound locale="de" />\n      </body>');
    expect(source).not.toContain('Layout');
    expect(imports(ctx, source)).toEqual([
      join(ctx.rootDir, 'components', 'NotFound'),
      join(ctx.srcDir, 'styles', 'globals.css'),
    ]);
  });

  it('renders the component inside the project Layout', () => {
    const ctx = project({ 'components/Layout.tsx': component, 'components/NotFound.tsx': component });
    const source = notFoundFile(ctx);

    expect(source).toMatch(/<Layout locale="de">\s*<NotFound locale="de" \/>\s*<\/Layout>/);
    expect(source.match(/<html/g)).toHaveLength(1);
    expect(imports(ctx, source)).toEqual([
      join(ctx.rootDir, 'components', 'Layout'),
      join(ctx.rootDir, 'components', 'NotFound'),
      join(ctx.srcDir, 'styles', 'globals.css'),
    ]);
  });

  it.each([
    'function Missing() { return null; }\nexport { Missing as default };\n',
    "export { default } from './ui/missing';\n",
    "export { helper, default } from './ui/missing';\n",
  ])('accepts the default export %j', (source) => {
    expect(notFoundFile(project({ 'components/NotFound.tsx': source }))).toContain('<NotFound locale="de" />');
  });

  it.each([
    'export function NotFound() { return null; }\n',
    "export { default as NotFound } from './ui/missing';\n",
    '// export default function NotFound() {}\nexport const NotFound = () => null;\n',
  ])('ignores a component without default export: %j', (source) => {
    expect(notFoundFile(project({ 'components/NotFound.tsx': source }))).toBe(plain);
  });

  it('is unchanged for the shipsite template', () => {
    const source = notFoundFile(
      project({ 'components/Layout.tsx': component, 'components/NotFound.tsx': component }, 'shipsite'),
    );

    expect(source).toBe(plain);
  });
});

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
