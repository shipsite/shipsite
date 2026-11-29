import { describe, it, expect, vi, afterEach } from 'vitest';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'fs';
import { tmpdir } from 'os';
import { dirname, join } from 'path';
import ts from 'typescript';
import { isStaticExport } from '../workspace/static-export';
import { generateWorkspace } from '../workspace/index';

const dirs: string[] = [];

afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
  for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true, force: true });
});

function generate(mode: 'dev' | 'build', files: Record<string, string> = {}) {
  const rootDir = mkdtempSync(join(tmpdir(), 'shipsite-workspace-'));
  dirs.push(rootDir);
  mkdirSync(join(rootDir, 'content'));
  for (const [file, source] of Object.entries(files)) {
    mkdirSync(dirname(join(rootDir, file)), { recursive: true });
    writeFileSync(join(rootDir, file), source);
  }
  writeFileSync(
    join(rootDir, 'shipsite.json'),
    JSON.stringify({ name: 'Example', url: 'https://example.com', template: 'custom', pages: [] }),
  );
  vi.spyOn(console, 'log').mockImplementation(() => {});
  generateWorkspace({ rootDir, mode });
  const read = (file: string) => readFileSync(join(rootDir, '.shipsite', file), 'utf-8');
  return {
    read,
    has: (file: string) => existsSync(join(rootDir, '.shipsite', file)),
    hasProxy: existsSync(join(rootDir, '.shipsite', 'src', 'proxy.ts')),
    nextConfig: read('next.config.ts'),
  };
}

/** Load a generated next.config.ts the way Next.js does, with `userConfig` as the project's own. */
function loadNextConfig(source: string, userConfig: object): unknown {
  const { outputText } = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, esModuleInterop: true },
  });
  const modules: Record<string, unknown> = {
    'next-intl/plugin': () => (config: object) => config,
    '@content-collections/next': { withContentCollections: (config: object) => config },
    '../next.config': { __esModule: true, default: userConfig },
  };
  const module = { exports: {} as { default?: unknown } };
  new Function('require', 'module', 'exports', outputText)(
    (name: string) => modules[name],
    module,
    module.exports,
  );
  return module.exports.default;
}

describe('isStaticExport', () => {
  it('is true for a build with SHIPSITE_OUTPUT=export', () => {
    vi.stubEnv('SHIPSITE_OUTPUT', 'export');
    expect(isStaticExport('build')).toBe(true);
  });

  it('is false for dev', () => {
    vi.stubEnv('SHIPSITE_OUTPUT', 'export');
    expect(isStaticExport('dev')).toBe(false);
  });

  it('ignores spaces around the value', () => {
    // `set SHIPSITE_OUTPUT=export && shipsite build` on Windows
    vi.stubEnv('SHIPSITE_OUTPUT', 'export ');
    expect(isStaticExport('build')).toBe(true);
  });

  it('is false for other values', () => {
    vi.stubEnv('SHIPSITE_OUTPUT', '');
    expect(isStaticExport('build')).toBe(false);
    vi.stubEnv('SHIPSITE_OUTPUT', 'standalone');
    expect(isStaticExport('build')).toBe(false);
  });
});

describe('generated workspace', () => {
  it('has no proxy for a static export', () => {
    vi.stubEnv('SHIPSITE_OUTPUT', 'export');
    const workspace = generate('build');

    expect(workspace.hasProxy).toBe(false);
    expect(workspace.nextConfig).toContain("output: 'export'");
  });

  it('has a proxy for a normal build', () => {
    vi.stubEnv('SHIPSITE_OUTPUT', '');
    const workspace = generate('build');

    expect(workspace.hasProxy).toBe(true);
    expect(workspace.nextConfig).not.toContain('output:');
  });

  it('has a proxy for dev, also with SHIPSITE_OUTPUT=export', () => {
    vi.stubEnv('SHIPSITE_OUTPUT', 'export');
    const workspace = generate('dev');

    expect(workspace.hasProxy).toBe(true);
    expect(workspace.nextConfig).not.toContain('output:');
  });

  it('forces sitemap and robots to be static', () => {
    const workspace = generate('build');

    expect(workspace.read('src/app/sitemap.ts')).toContain("export const dynamic = 'force-static';");
    expect(workspace.read('src/app/robots.ts')).toContain("export const dynamic = 'force-static';");
  });
});

describe('files that a project can bring in public/', () => {
  const routes = {
    'robots.txt': 'src/app/robots.ts',
    'sitemap.xml': 'src/app/sitemap.ts',
    'llms.txt': 'src/app/llms.txt/route.ts',
    'llms-full.txt': 'src/app/llms-full.txt/route.ts',
  };
  const modes = [
    ['dev', ''],
    ['build', ''],
    ['build', 'export'],
  ] as const;

  /** The names of the files whose route was generated. */
  function generated(mode: 'dev' | 'build', files: Record<string, string>): string[] {
    const workspace = generate(mode, files);
    return Object.entries(routes)
      .filter(([, route]) => workspace.has(route))
      .map(([name]) => name);
  }

  it.each(modes)('are all generated without own files (%s, SHIPSITE_OUTPUT=%j)', (mode, value) => {
    vi.stubEnv('SHIPSITE_OUTPUT', value);

    expect(generated(mode, { 'public/favicon.ico': '' })).toEqual(Object.keys(routes));
  });

  describe.each(Object.keys(routes))('public/%s', (name) => {
    it.each(modes)('replaces the generated one (%s, SHIPSITE_OUTPUT=%j)', (mode, value) => {
      vi.stubEnv('SHIPSITE_OUTPUT', value);

      expect(generated(mode, { [`public/${name}`]: 'own' })).toEqual(
        Object.keys(routes).filter((other) => other !== name),
      );
    });
  });

  it('generates the routes of llms.txt and llms-full.txt with their own generator', () => {
    const workspace = generate('build');

    const llms = workspace.read('src/app/llms.txt/route.ts');
    expect(llms).toContain('generateLlmsTxt()');
    expect(llms).not.toContain('generateLlmsFullTxt');
    const full = workspace.read('src/app/llms-full.txt/route.ts');
    expect(full).toContain('generateLlmsFullTxt()');
    expect(full).not.toMatch(/generateLlmsTxt\b/);
  });

  it('generates the routes next to a broken link of the same name', () => {
    const rootDir = mkdtempSync(join(tmpdir(), 'shipsite-workspace-'));
    dirs.push(rootDir);
    mkdirSync(join(rootDir, 'content'));
    mkdirSync(join(rootDir, 'public'));
    symlinkSync(join(rootDir, 'public', 'missing'), join(rootDir, 'public', 'robots.txt'));
    writeFileSync(
      join(rootDir, 'shipsite.json'),
      JSON.stringify({ name: 'Example', url: 'https://example.com', template: 'custom', pages: [] }),
    );
    vi.spyOn(console, 'log').mockImplementation(() => {});

    expect(() => generateWorkspace({ rootDir, mode: 'build' })).not.toThrow();
    expect(existsSync(join(rootDir, '.shipsite', 'src', 'app', 'robots.ts'))).toBe(true);
  });

  // Server mode only serves a file of public/ at its exact address
  it.each(['public/Robots.txt', 'public/de/robots.txt', 'public/robots.txt/notes', 'robots.txt'])(
    'keeps the generated one next to %s',
    (file) => {
      expect(generated('build', { [file]: 'own' })).toEqual(Object.keys(routes));
    },
  );
});

describe("output: 'export' in the project's next.config", () => {
  const files = { 'next.config.ts': "export default { output: 'export' };\n" };

  it('stops a normal build', () => {
    vi.stubEnv('SHIPSITE_OUTPUT', '');
    const { nextConfig } = generate('build', files);

    expect(() => loadNextConfig(nextConfig, { output: 'export' })).toThrow(
      'Remove it and run: SHIPSITE_OUTPUT=export shipsite build',
    );
  });

  it.each([{}, { output: 'standalone' }])('accepts %j', (userConfig) => {
    vi.stubEnv('SHIPSITE_OUTPUT', '');
    const { nextConfig } = generate('build', files);

    expect(loadNextConfig(nextConfig, userConfig)).toMatchObject(userConfig);
  });

  it.each([
    ['dev', ''],
    ['build', 'export'],
  ] as const)('is allowed for %s with SHIPSITE_OUTPUT=%j', (mode, value) => {
    vi.stubEnv('SHIPSITE_OUTPUT', value);
    const { nextConfig } = generate(mode, files);

    expect(loadNextConfig(nextConfig, { output: 'export' })).toMatchObject({ output: 'export' });
  });
});
