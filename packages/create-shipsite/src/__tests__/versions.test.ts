import { describe, expect, it } from 'vitest';
import { readFileSync } from 'fs';
import { subset } from 'semver';
import { generateProjectFiles } from '../scaffold';
import { DEPENDENCY_VERSIONS } from '../versions';

interface PackageJson {
  dependencies?: Record<string, string>;
  devDependencies?: Record<string, string>;
}

function readPackageJson(path: string): PackageJson {
  return JSON.parse(readFileSync(new URL(`../../../../${path}/package.json`, import.meta.url), 'utf-8'));
}

const references = ['packages/core', 'packages/components', 'examples/minimal'].map((path) => {
  const { dependencies, devDependencies } = readPackageJson(path);
  return { path, ranges: { ...dependencies, ...devDependencies } };
});

// New projects use a newer Node than the oldest one that core and components support
const checked = Object.entries<string>(DEPENDENCY_VERSIONS).filter(([name]) => name !== '@types/node');

describe('versions of new projects', () => {
  it.each(checked)('%s %s matches core, components and the example', (name, range) => {
    const found = references.filter((reference) => name in reference.ranges);
    expect(found, `${name} is in none of them, so nothing would tell that it is old`).not.toEqual([]);
    for (const { path, ranges } of found) {
      expect(subset(range, ranges[name]!), `${path} wants ${name} ${ranges[name]}`).toBe(true);
    }
  });

  it.each(['shipsite', 'custom'] as const)('are the ones in a new %s project', (template) => {
    const file = generateProjectFiles({ projectName: 'site', template, cliVersion: '1.2.3' }).find(
      ({ path }) => path === 'package.json',
    );
    const { dependencies, devDependencies } = JSON.parse(file!.content) as PackageJson;
    for (const [name, range] of Object.entries({ ...dependencies, ...devDependencies })) {
      const own = name.startsWith('@shipsite.dev/');
      expect(range, name).toBe(own ? '^1.2.3' : (DEPENDENCY_VERSIONS as Record<string, string>)[name]);
    }
  });
});

describe('create-shipsite', () => {
  // From 1.1 on, @clack/prompts imports util.styleText, which Node 20.9 to 20.11 do not have
  it('stays on the @clack/prompts that starts with every supported Node version', () => {
    expect(readPackageJson('packages/create-shipsite').dependencies?.['@clack/prompts']).toMatch(/^~1\.0\./);
  });
});
