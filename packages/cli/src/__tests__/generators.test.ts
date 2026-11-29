import { describe, it, expect, vi, afterEach } from 'vitest';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'fs';
import { tmpdir } from 'os';
import { dirname, join, resolve } from 'path';
import { transformSync } from 'esbuild';
import { generateAiConfig } from '../workspace/generators/ai-config';
import { generateLayout } from '../workspace/generators/layout';
import { generatePage } from '../workspace/generators/page';
import { generateProjectFiles } from '../workspace/generators/project-files';
import { PLACEHOLDER_IMAGE } from '../placeholder-image';
import type { GeneratorContext } from '../workspace/types';

vi.mock('fs', async (importOriginal) => {
  const fs = await importOriginal<typeof import('fs')>();
  return { ...fs, existsSync: vi.fn(fs.existsSync) };
});

const dirs: string[] = [];

afterEach(async () => {
  const fs = await vi.importActual<typeof import('fs')>('fs');
  vi.mocked(existsSync).mockImplementation(fs.existsSync);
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

/** Run a generated file with `modules` as everything it can import. */
function load(source: string, modules: Record<string, unknown>): Record<string, any> {
  const { code } = transformSync(source, {
    loader: 'tsx',
    format: 'cjs',
    target: 'es2022',
    jsx: 'automatic',
  });
  const jsx = (type: unknown, props: object) => ({ type, props });
  const all: Record<string, unknown> = {
    react: { isValidElement: (value: any) => value?.$$typeof === element },
    'react/jsx-runtime': { jsx, jsxs: jsx },
    ...modules,
  };
  const module = { exports: {} };
  new Function('require', 'module', 'exports', code)(
    (name: string) => {
      if (!(name in all)) throw new Error(`Unexpected import: ${name}`);
      return all[name];
    },
    module,
    module.exports,
  );
  return module.exports;
}

// How React marks its objects
const memo = Symbol.for('react.memo');
const element = Symbol.for('react.transitional.element');
const clientReference = Symbol.for('react.client.reference');

/** The elements of a generated page as HTML, without a dependency on React. */
function render(node: any): string {
  if (typeof node !== 'object' || node === null) return node ? String(node) : '';
  if (Array.isArray(node)) return node.map(render).join('');
  const { children, ...props } = node.props;
  if (typeof node.type === 'function') return render(node.type(node.props));
  if (node.type.$$typeof === memo) return render(node.type.type(node.props));
  const attributes = Object.entries(props)
    .filter(([, value]) => typeof value === 'string')
    .map(([name, value]) => ` ${name}="${value}"`)
    .join('');
  return `<${node.type}${attributes}>${render(children)}</${node.type}>`;
}

function notFoundFile(ctx: GeneratorContext): string {
  generateLayout(ctx);
  return readFileSync(join(ctx.srcDir, 'app', 'not-found.tsx'), 'utf-8');
}

/** The generated not-found page as HTML, with `notFoundModule` as components/NotFound. */
function notFoundHtml(notFoundModule: object): string {
  const source = notFoundFile(
    project({ 'components/Layout.tsx': component, 'components/NotFound.tsx': component }),
  );
  const page = load(source, {
    '../../../components/Layout': {
      __esModule: true,
      default: ({ children, locale }: any) => ({ type: 'main', props: { lang: locale, children } }),
    },
    '../../components/NotFound': { __esModule: true, ...notFoundModule },
    '../styles/globals.css': {},
  });
  return render(page.default({}));
}

/** Resolve the relative imports of the generated not-found page. */
function imports(ctx: GeneratorContext, source: string): string[] {
  return [...source.matchAll(/^import (?:[*\w ]+ from )?'(\.[^']+)';$/gm)].map(([, path]) =>
    resolve(ctx.srcDir, 'app', path),
  );
}

const component = 'export default function Component() { return null; }\n';

describe('generated root not-found page', () => {
  const plain = notFoundFile(project());
  const plainHtml = '<html lang="de"><body><h1>404 — Page Not Found</h1></body></html>';

  it('is the plain page without a NotFound component', () => {
    const source = notFoundFile(project({ 'components/Layout.tsx': component }));

    expect(source).toBe(plain);
    expect(render(load(source, {}).default({}))).toBe(plainHtml);
    expect(source).not.toContain('import');
  });

  it.each(['tsx', 'jsx'])('renders components/NotFound.%s without a Layout', (ext) => {
    const ctx = project({ [`components/NotFound.${ext}`]: component });
    const source = notFoundFile(ctx);

    expect(source).toContain('<html lang="de" suppressHydrationWarning>');
    expect(source).toContain('<body>\n        <NotFound locale="de" />\n      </body>');
    expect(source).not.toContain('Layout');
    // Through the link in .shipsite, as TypeScript would otherwise see a file without exports twice
    expect(imports(ctx, source)).toEqual([
      join(ctx.shipSiteDir, 'components', 'NotFound'),
      join(ctx.srcDir, 'styles', 'globals.css'),
    ]);
  });

  it('renders the component inside the project Layout', () => {
    const ctx = project({ 'components/Layout.tsx': component, 'components/NotFound.tsx': component });
    const source = notFoundFile(ctx);

    expect(source.match(/<html lang="de" suppressHydrationWarning>/g)).toHaveLength(1);
    expect(imports(ctx, source)).toEqual([
      join(ctx.rootDir, 'components', 'Layout'),
      join(ctx.shipSiteDir, 'components', 'NotFound'),
      join(ctx.srcDir, 'styles', 'globals.css'),
    ]);
  });

  const Missing = ({ locale }: { locale: string }) => ({ type: 'h1', props: { children: `Missing ${locale}` } });

  it.each([
    ['a function', Missing],
    ['an object marked by React, such as memo', { $$typeof: memo, type: Missing }],
  ])('shows a default export that is %s once, inside the Layout, with the default locale', (_, component) => {
    const html = notFoundHtml({ default: component });

    expect(html).toBe('<html lang="de"><body><main lang="de"><h1>Missing de</h1></main></body></html>');
  });

  it.each([
    ['nothing', {}],
    ['only a named export', { NotFound: Missing }],
    // CommonJS: the default export is `module.exports`
    ['an empty object', { default: {} }],
    ['an object with other keys', { default: { helper: Missing } }],
    ['a string', { default: 'text' }],
    ['an element', { default: { $$typeof: element, type: 'h1', props: {} } }],
    // A 'use client' file in CommonJS: every property looks like a component
    ['one client reference for the whole file', { $$typeof: clientReference, default: Missing }],
  ])('is the plain page if the file exports %s', (_, notFoundModule) => {
    expect(notFoundHtml(notFoundModule)).toBe(plainHtml);
  });

  it('imports the file as a namespace, which also builds without a default export', () => {
    const source = notFoundFile(project({ 'components/NotFound.tsx': 'export const other = 1;\n' }));

    expect(source).toContain("// @ts-ignore\nimport * as NotFoundModule from '../../components/NotFound';");
    expect(source).not.toMatch(/^import NotFound /m);
  });

  it.each(['notfound.tsx', 'Notfound.jsx', 'NotFound.ts'])('ignores components/%s', async (file) => {
    // Find files as macOS does, so that the test also means something on Linux
    const fs = await vi.importActual<typeof import('fs')>('fs');
    vi.mocked(existsSync).mockImplementation((path) => {
      const parent = dirname(String(path));
      const name = String(path).slice(parent.length + 1).toLowerCase();
      return fs.existsSync(parent) && readdirSync(parent).some((entry) => entry.toLowerCase() === name);
    });

    expect(notFoundFile(project({ [`components/${file}`]: component }))).toBe(plain);
  });

  it('is unchanged for the shipsite template', () => {
    const source = notFoundFile(
      project({ 'components/Layout.tsx': component, 'components/NotFound.tsx': component }, 'shipsite'),
    );

    expect(source).toBe(plain);
  });
});

describe('generated tsconfig', () => {
  it('checks all types again in every build', () => {
    const ctx = project();
    generateProjectFiles(ctx);
    const tsconfig = JSON.parse(readFileSync(join(ctx.shipSiteDir, 'tsconfig.json'), 'utf-8'));
    // Must be set: Next.js adds `incremental: true` to a tsconfig that does not say
    expect(tsconfig.compilerOptions.incremental).toBe(false);
  });
});

describe('generated root layout', () => {
  it.each(['custom', 'shipsite'])('has no <html> of its own for the %s template', (template) => {
    const ctx = project({ 'components/NotFound.tsx': component }, template);
    generateLayout(ctx);
    const source = readFileSync(join(ctx.srcDir, 'app', 'layout.tsx'), 'utf-8');

    expect(source).toContain('children');
    expect(source).not.toContain('<html');
    expect(source).not.toContain('<body');
  });
});

describe('generated AI instructions', () => {
  it.each(['CLAUDE.md', '.claude/skills/shipsite/SKILL.md'])('describe NotFound.tsx in %s', (file) => {
    const ctx = project();
    generateAiConfig(ctx);
    const line = readFileSync(join(ctx.rootDir, file), 'utf-8')
      .split('\n')
      .find((text) => text.includes('`components/NotFound.tsx`'));

    expect(line).toContain('Next includes it in every page');
    expect(line).toContain('`headers()` or `cookies()`');
    expect(line).toContain('with only the `locale` prop (a component that needs other props fails the build)');
    expect(line).toContain('`useSearchParams()` in it needs a `<Suspense>` boundary');
    expect(line).toContain('Next also includes the `Layout` of the 404 page in every page');
    expect(line).toContain('no route params (`useParams()` is empty)');
    expect(line).toContain('`Layout.tsx` must not depend on them');
  });
});

describe('generated page metadata', () => {
  interface Case {
    template?: string;
    image?: string;
    ogImage?: string;
    noindex?: boolean;
    /** `noindex` in the front matter of the requested locale */
    ownNoindex?: boolean;
    missing?: boolean;
  }

  async function metadata({ template = 'custom', image, ogImage, noindex = false, ownNoindex, missing = false }: Case) {
    const ctx = project({}, template);
    generatePage(ctx);
    const source = readFileSync(join(ctx.srcDir, 'app', '[locale]', '[[...slug]]', 'page.tsx'), 'utf-8');
    const page = load(source, {
      'next-intl/server': {},
      'next/navigation': {},
      '@shipsite.dev/components': {},
      '@shipsite.dev/core/mdx': {
        getPageContent: async () => {
          if (missing) throw new Error('Missing content');
          return { frontmatter: { title: 'Title', description: 'Description', image, noindex: ownNoindex } };
        },
      },
      '@shipsite.dev/core/pages': {
        getPageBySlug: () => ({ slug: 'secret', type: 'page', content: 'secret' }),
        buildCanonicalUrl: () => 'https://example.com/secret',
        getAlternateUrls: () => ({}),
        isNoIndexPage: () => noindex,
      },
      '@shipsite.dev/core/blog': {},
      '@shipsite.dev/core/config': { getConfig: () => ({ name: 'Example', ogImage }) },
    });
    return page.generateMetadata({ params: Promise.resolve({ locale: 'en', slug: ['secret'] }) });
  }

  const robots = { index: false, follow: true };

  it.each([false, true])('adds the robots value of a noindex page (content missing: %s)', async (missing) => {
    expect((await metadata({ noindex: true, missing })).robots).toEqual(robots);
  });

  it.each([false, true])('adds no robots value to other pages (content missing: %s)', async (missing) => {
    expect(await metadata({ missing })).not.toHaveProperty('robots');
  });

  it('adds the robots value if only the requested locale says noindex', async () => {
    expect((await metadata({ ownNoindex: true })).robots).toEqual(robots);
  });

  it('keeps the robots value of a noindex page if the requested locale says nothing', async () => {
    expect((await metadata({ noindex: true, ownNoindex: false })).robots).toEqual(robots);
  });

  it.each([
    ['/own.png', '/og.png', '/own.png'],
    [undefined, '/og.png', '/og.png'],
    ['', '/og.png', '/og.png'],
    [PLACEHOLDER_IMAGE, '/og.png', '/og.png'],
    ['/cover.svg', '/og.png', '/og.png'],
    ['https://cdn.example.com/cover.SVG?v=2', '/og.png', '/og.png'],
    ['/cover.svg#large', '/og.png', '/og.png'],
    ['/diagram.svg.png', '/og.png', '/diagram.svg.png'],
    ['/own.png', undefined, '/own.png'],
  ])('shares the image %j with ogImage %j as %j', async (image, ogImage, expected) => {
    for (const template of ['custom', 'shipsite']) {
      const result = await metadata({ template, image, ogImage });

      expect(result.openGraph.images).toEqual([expected]);
      expect(result.twitter).toEqual({ card: 'summary_large_image', images: [expected] });
    }
  });

  it.each([
    [undefined, undefined],
    [PLACEHOLDER_IMAGE, undefined],
    ['/cover.svg', '/og.svg'],
    [undefined, PLACEHOLDER_IMAGE],
  ])('shares nothing for the image %j with ogImage %j', async (image, ogImage) => {
    const result = await metadata({ image, ogImage });

    expect(result.openGraph).not.toHaveProperty('images');
    expect(result).not.toHaveProperty('twitter');
  });
});
