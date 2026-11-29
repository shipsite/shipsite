import { describe, it, expect, vi, afterEach } from 'vitest';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'fs';
import { tmpdir } from 'os';
import { join } from 'path';
import { isStaticExport } from '../workspace/static-export';
import { generateWorkspace } from '../workspace/index';

const dirs: string[] = [];

afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
  for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true, force: true });
});

function generate(mode: 'dev' | 'build') {
  const rootDir = mkdtempSync(join(tmpdir(), 'shipsite-workspace-'));
  dirs.push(rootDir);
  mkdirSync(join(rootDir, 'content'));
  writeFileSync(
    join(rootDir, 'shipsite.json'),
    JSON.stringify({ name: 'Example', url: 'https://example.com', template: 'custom', pages: [] }),
  );
  vi.spyOn(console, 'log').mockImplementation(() => {});
  generateWorkspace({ rootDir, mode });
  const read = (file: string) => readFileSync(join(rootDir, '.shipsite', file), 'utf-8');
  return {
    read,
    hasProxy: existsSync(join(rootDir, '.shipsite', 'src', 'proxy.ts')),
    nextConfig: read('next.config.ts'),
  };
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
