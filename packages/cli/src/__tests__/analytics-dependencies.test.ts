import { describe, it, expect, afterEach } from 'vitest';
import { mkdtempSync, readFileSync, rmSync } from 'fs';
import { tmpdir } from 'os';
import { join } from 'path';
import { generateProjectFiles } from '../workspace/generators/project-files';
import { ANALYTICS_DEPS } from '../workspace/sync-dependencies';

const dirs: string[] = [];

afterEach(() => {
  for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true, force: true });
});

/** What `.shipsite/package.json` lists for these analytics settings. */
function listed(analytics?: Record<string, unknown>): Record<string, string> {
  const rootDir = mkdtempSync(join(tmpdir(), 'shipsite-analytics-'));
  dirs.push(rootDir);
  generateProjectFiles({ rootDir, shipSiteDir: rootDir, srcDir: rootDir, config: { analytics }, mode: 'build' });
  return JSON.parse(readFileSync(join(rootDir, 'package.json'), 'utf-8')).dependencies ?? {};
}

const readJson = (path: string) =>
  JSON.parse(readFileSync(new URL(`../../../../${path}`, import.meta.url), 'utf-8'));

describe('analytics packages', () => {
  it('are not listed without analytics settings', () => {
    expect(listed()).toEqual({});
    expect(listed({})).toEqual({});
  });

  it.each(Object.entries(ANALYTICS_DEPS))('include the one of %s exactly if it is on', (setting, { pkg, version }) => {
    expect(listed({ [setting]: true })).toEqual({ [pkg]: version });
    expect(listed({ [setting]: false })).toEqual({});
  });

  it('belong to settings that shipsite.json has', () => {
    const settings = Object.keys(readJson('packages/core/shipsite.schema.json').properties.analytics.properties);
    expect(settings).toEqual(expect.arrayContaining(Object.keys(ANALYTICS_DEPS)));
  });

  // @next/third-parties is released with Next.js, and an older major does not accept a newer Next.js
  it('have a @next/third-parties of the same major version as Next.js', () => {
    const major = (range: string) => range.match(/\d+/)![0];
    const { next } = readJson('examples/minimal/package.json').dependencies;
    expect(major(ANALYTICS_DEPS.googleTagManager!.version)).toBe(major(next));
  });
});
