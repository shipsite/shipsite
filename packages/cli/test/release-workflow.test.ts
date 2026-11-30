import { describe, it, expect, afterEach } from 'vitest';
import { execFileSync } from 'child_process';
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync } from 'fs';
import { tmpdir } from 'os';
import { delimiter, dirname, join } from 'path';
import { load } from 'js-yaml';

interface Step {
  name?: string;
  run?: string;
  'working-directory'?: string;
}

const root = new URL('../../../', import.meta.url);
const workflow = load(readFileSync(new URL('.github/workflows/release.yml', root), 'utf-8')) as {
  jobs: { publish: { steps: Step[] } };
};
const { steps } = workflow.jobs.publish;
const manifests = ['core', 'components', 'cli', 'create-shipsite'].map((name) => `packages/${name}/package.json`);

const dirs: string[] = [];

afterEach(() => {
  for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true, force: true });
});

describe('release.yml', () => {
  // The step is a bash script
  it.skipIf(process.platform === 'win32')('sets the version, and the range of core where a package depends on it', () => {
    const dir = mkdtempSync(join(tmpdir(), 'shipsite-release-'));
    dirs.push(dir);
    for (const manifest of manifests) {
      mkdirSync(dirname(join(dir, manifest)), { recursive: true });
      copyFileSync(new URL(manifest, root), join(dir, manifest));
    }
    const step = steps.find(({ name }) => name === 'Update package versions');
    const script = step?.run?.replaceAll('${{ env.VERSION }}', '1.2.3') ?? '';

    // The script calls `node`
    const PATH = `${dirname(process.execPath)}${delimiter}${process.env.PATH}`;
    execFileSync('bash', ['-e', '-c', script], { cwd: dir, env: { ...process.env, PATH } });

    const ranges: Record<string, string> = {};
    for (const manifest of manifests) {
      const { name, version, dependencies } = JSON.parse(readFileSync(join(dir, manifest), 'utf-8'));
      expect(version, name).toBe('1.2.3');
      const range = dependencies?.['@shipsite.dev/core'];
      if (range) ranges[name] = range;
    }
    expect(ranges).toEqual({ '@shipsite.dev/cli': '^1.2.3' });
  });

  it('publishes the CLI only after npm serves core and components', () => {
    const order = steps.flatMap((step) => {
      if (step.run?.startsWith('npm publish')) return [step['working-directory']];
      return step.name === 'Wait until npm serves the new core and components' ? ['wait'] : [];
    });

    expect(order).toEqual([
      'packages/core',
      'packages/components',
      'wait',
      'packages/cli',
      'packages/create-shipsite',
    ]);
  });
});
